import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { prisma } from "@spottie/db";
import { auth } from "./auth";
import { allowedOrigins, env } from "./env";
import { AppError } from "./lib/errors";
import { jsonEtag } from "./lib/http-cache";
import { QUEUES, runLoop } from "./lib/jobs";
import { configureCors, deleteKeys } from "./lib/storage";
import { sweepAbandonedDemos } from "./lib/demos";
import { markImportFailed, runImport } from "./imports/runner";
import { albums } from "./routes/albums";
import { billing, stripeWebhook } from "./routes/billing";
import { withSession, type AppEnv } from "./routes/context";
import { imports, recentImports } from "./routes/imports";
import { me } from "./routes/me";
import { publicRoutes } from "./routes/public";
import { storageRoutes } from "./routes/storage";

const app = new Hono<AppEnv>();

app.use("/api/*", logger());
// api.spottie.co is called from app.spottie.co (and links from spottie.co), with cookies.
app.use("/api/*", cors({ origin: allowedOrigins, credentials: true, maxAge: 600 }));
// Smaller answers: gzip for JSON/HTML/SVG (photo lists full of signed URLs shrink ~5×; zips and images are
// left alone), and ETags so an unchanged JSON answer comes back as an empty 304. See lib/http-cache.ts.
app.use("/api/*", compress());
app.use("/api/*", jsonEtag);
app.get("/api/health", (c) => c.json({ ok: true }));
app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

// Stripe calls this server to server: no session, and the raw body must reach the signature check untouched.
app.post("/api/billing/webhook", stripeWebhook);

// Local storage driver: signed file URLs (no session); see lib/storage.ts.
app.route("/api/storage", storageRoutes);

app.use("/api/*", withSession);
app.route("/api/me", me);
app.route("/api/billing", billing);
app.route("/api/albums", albums);
app.route("/api/albums", imports);
app.route("/api/imports", recentImports);
app.route("/api/public", publicRoutes);
app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

// The web app and the landing site are deployed on their own (apps/webapp, apps/landing).
app.get("/", (c) => c.json({ name: "spottie api", app: env.APP_URL }));
app.get("/robots.txt", (c) => c.text("User-agent: *\nDisallow: /\n"));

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
    await sweepAbandonedDemos();
  };
  setInterval(() => sweep().catch((e) => console.error("[sweep]", e)), 15 * 60_000);
}
