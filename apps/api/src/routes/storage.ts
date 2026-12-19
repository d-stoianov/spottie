import { Hono } from "hono";
import { stream } from "hono/streaming";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { MAX_ZIP_BYTES } from "@spottie/shared";
import { DRIVER, IMAGE_CACHE_CONTROL, localPath, mimeFromName, verifyLocal } from "../lib/storage";

/**
 * Local storage driver (dev): the signed URLs from presignPut/presignGet point here, through the
 * app's /api proxy. Each URL carries an expiry and an HMAC over method + key, like an S3 presigned
 * URL, so no session is needed. Not mounted when STORAGE_DRIVER=s3.
 */
const keyOf = (path: string) => path.replace(/^\/api\/storage\//, "").split("/").map(decodeURIComponent).join("/");

export const storageRoutes = new Hono()
  .put("/*", async (c) => {
    if (DRIVER !== "local") return c.notFound();
    const key = keyOf(c.req.path);
    if (!verifyLocal("PUT", key, c.req.query("exp"), c.req.query("sig"))) return c.text("Forbidden", 403);
    if (Number(c.req.header("content-length") ?? 0) > MAX_ZIP_BYTES) return c.text("Too large", 413);
    const body = c.req.raw.body;
    if (!body) return c.text("Empty body", 400);
    const file = localPath(key);
    await mkdir(dirname(file), { recursive: true });
    // Write to a temp file and rename, so a cancelled upload never leaves a half-written photo.
    const tmp = `${file}.${process.pid}.${Date.now()}.part`;
    try {
      await pipeline(Readable.fromWeb(body as unknown as WebReadableStream), createWriteStream(tmp));
      await rename(tmp, file);
    } catch (e) {
      await rm(tmp, { force: true });
      throw e;
    }
    return c.body(null, 200);
  })
  .get("/*", async (c) => {
    if (DRIVER !== "local") return c.notFound();
    const key = keyOf(c.req.path);
    if (!verifyLocal("GET", key, c.req.query("exp"), c.req.query("sig"))) return c.text("Forbidden", 403);
    const file = localPath(key);
    const st = await stat(file).catch(() => null);
    if (!st?.isFile()) return c.text("Not found", 404);
    c.header("Content-Type", mimeFromName(key) ?? "application/octet-stream");
    c.header("Content-Length", String(st.size));
    c.header("Cache-Control", IMAGE_CACHE_CONTROL);
    const dl = c.req.query("dl");
    if (dl) c.header("Content-Disposition", `attachment; filename="${dl.replace(/"/g, "")}"`);
    return stream(c, async (out) => {
      for await (const chunk of createReadStream(file)) await out.write(chunk as Uint8Array);
    });
  });
