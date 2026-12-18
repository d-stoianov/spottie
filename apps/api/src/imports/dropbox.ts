import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { MAX_PHOTO_BYTES } from "@spottie/shared";
import { ingestPhoto } from "../lib/ingest";
import { mimeFromName } from "../lib/storage";
import type { ImportContext } from "./runner";
import { importZipFile } from "./zip";

const HOSTS = /(^|\.)dropbox\.com$/;

/**
 * Normalise a Dropbox shared link (folder or file) to its direct-download form.
 * Dropbox serves shared *folders* as a zip with dl=1, so no API key is needed.
 */
export function dropboxDownloadUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !HOSTS.test(url.hostname)) return null;
  if (!/^\/(scl\/fo|scl\/fi|sh|s)\//.test(url.pathname)) return null;
  url.searchParams.set("dl", "1");
  return url.toString();
}

export async function runDropboxImport(ctx: ImportContext) {
  const { url } = ctx.imp.params as { url: string };
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30 * 60_000) });
  if (!res.ok || !res.body) throw new Error(`Dropbox returned ${res.status}. Is the link shared with "anyone with the link"?`);
  const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
  const disposition = res.headers.get("content-disposition") ?? "";
  const filename = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1];
  const name = filename ? decodeURIComponent(filename) : "photo.jpg";
  // Dead or private links come back as an HTML page with status 200.
  if (type.startsWith("text/") || (!filename && !type.startsWith("image/"))) {
    throw new Error('That Dropbox link doesn\'t work. Make sure it is shared with "anyone with the link".');
  }

  // A single shared photo.
  const imageMime = type.startsWith("image/") ? type : mimeFromName(name);
  if (imageMime && type !== "application/zip") {
    await ctx.progress({ total: 1 });
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > MAX_PHOTO_BYTES || !ctx.reserve()) return ctx.progress({ skipped: 1 });
    await ingestPhoto({ albumId: ctx.imp.albumId, importId: ctx.imp.id, name, mimeType: imageMime, body });
    return ctx.progress({ imported: 1 });
  }
  if (type !== "application/zip" && type !== "application/octet-stream") {
    throw new Error("That Dropbox link isn't a shared folder or photo.");
  }

  const dir = await mkdtemp(join(tmpdir(), "spottie-dropbox-"));
  try {
    const path = join(dir, "folder.zip");
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(path));
    await importZipFile(ctx, path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
