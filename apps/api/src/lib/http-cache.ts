import { createHash } from "node:crypto";
import type { MiddlewareHandler } from "hono";

/**
 * ETags for JSON answers to GET: the browser keeps the last body and asks again with If-None-Match,
 * and an unchanged answer comes back as an empty 304. Polling (processing albums, imports) and
 * refetches after navigating then cost a few hundred bytes instead of the whole photo list.
 * Bodies stay the same between refetches because read URLs are signed per hour (lib/storage.ts).
 *
 * Only JSON is hashed: downloads stream zips and images, which must never be buffered here.
 * `Cache-Control: private, no-cache` lets the browser store the body but check with us before using it,
 * so a stale answer is never shown; routes that set their own Cache-Control keep it.
 */
export const jsonEtag: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.req.method !== "GET" || c.res.status !== 200) return;
  if (!c.res.headers.get("Content-Type")?.startsWith("application/json") || c.res.headers.has("ETag")) return;

  const body = await c.res.clone().arrayBuffer();
  const tag = `"${createHash("sha1").update(new Uint8Array(body)).digest("base64url")}"`;
  if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "private, no-cache");
  const ifNoneMatch = c.req.header("If-None-Match");
  if (ifNoneMatch?.split(",").some((t) => t.trim().replace(/^W\//, "") === tag)) {
    await c.res.body?.cancel();
    // Hono carries the old headers (CORS, Vary, Cache-Control) over to the new response; drop the body's own.
    c.res = new Response(null, { status: 304, headers: { ETag: tag } });
    for (const h of ["Content-Length", "Content-Type", "Content-Encoding"]) c.res.headers.delete(h);
    return;
  }
  c.res.headers.set("ETag", tag);
};
