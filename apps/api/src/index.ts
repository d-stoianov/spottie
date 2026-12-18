import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { prisma } from "@spottie/db";
import { auth } from "./auth";
import { env } from "./env";
import { AppError } from "./lib/errors";
import { QUEUES, runLoop } from "./lib/jobs";
import { configureCors, deleteKeys } from "./lib/storage";
import { markImportFailed, runImport } from "./imports/runner";
import { albums } from "./routes/albums";
import { withSession, type AppEnv } from "./routes/context";
import { imports, recentImports } from "./routes/imports";
import { me } from "./routes/me";
import { publicRoutes } from "./routes/public";

const app = new Hono<AppEnv>();

app.use("/api/*", logger());
app.get("/api/health", (c) => c.json({ ok: true }));
app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.use("/api/*", withSession);
app.route("/api/me", me);
app.route("/api/albums", albums);
app.route("/api/albums", imports);
app.route("/api/imports", recentImports);
app.route("/api/public", publicRoutes);
app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

// Production: serve the built web app (SPA) from the same origin.
const webDist = resolve(env.WEB_DIST ?? "../web/dist");
if (existsSync(resolve(webDist, "index.html"))) {
  const indexHtml = readFileSync(resolve(webDist, "index.html"), "utf8");
  app.use("/assets/*", serveStatic({ root: webDist, onFound: (_p, c) => c.header("Cache-Control", "public, max-age=31536000, immutable") }));
  app.use("*", serveStatic({ root: webDist }));
  app.get("*", (c) => c.html(indexHtml));
}

app.onError((err, c) => {
  if (err instanceof AppError) return c.json({ error: err.message, code: err.code, params: err.params }, err.status);
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Something went wrong" }, 500);
});

serve({ fetch: app.fetch, port: env.PORT, hostname: "::" }, (info) => {
  console.log(`[api] listening on :${info.port}`);
});

if (env.S3_CONFIGURE_CORS) {
  configureCors([new URL(env.APP_URL).origin])
    .then(() => console.log(`[storage] bucket CORS allows ${new URL(env.APP_URL).origin}`))
    .catch((err) => console.warn("[storage] could not set bucket CORS:", err.message));
}

if (env.RUN_JOBS) {
  runLoop(QUEUES.importRun, runImport, markImportFailed);
  // Housekeeping: abandoned browser uploads and old finished jobs.
  const sweep = async () => {
    const stale = await prisma.photo.findMany({
      where: { status: "PENDING_UPLOAD", createdAt: { lt: new Date(Date.now() - 24 * 3600_000) } },
      select: { id: true, storageKey: true },
      take: 1000,
    });
    if (stale.length) {
      await deleteKeys(stale.map((p) => p.storageKey));
      await prisma.photo.deleteMany({ where: { id: { in: stale.map((p) => p.id) } } });
    }
    await prisma.job.deleteMany({ where: { status: "DONE", updatedAt: { lt: new Date(Date.now() - 7 * 24 * 3600_000) } } });
  };
  setInterval(() => sweep().catch((e) => console.error("[sweep]", e)), 15 * 60_000);
}
