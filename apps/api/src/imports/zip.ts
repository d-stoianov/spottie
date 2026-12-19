import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import yauzl, { type Entry, type ZipFile } from "yauzl";
import { deleteKeys, getStream, mimeFromName } from "../lib/storage";
import { StorageFullError, type ImportContext } from "./runner";

const openZip = (path: string) =>
  new Promise<ZipFile>((resolve, reject) =>
    yauzl.open(path, { lazyEntries: true, autoClose: true }, (err, zip) => (err ? reject(err) : resolve(zip))),
  );

const readEntry = (zip: ZipFile, entry: Entry) =>
  new Promise<Buffer>((resolve, reject) =>
    zip.openReadStream(entry, (err, stream) => {
      if (err) return reject(err);
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => resolve(Buffer.concat(chunks)));
      stream.on("error", reject);
    }),
  );

function isImageEntry(entry: Entry) {
  const name = entry.fileName;
  if (name.endsWith("/") || name.startsWith("__MACOSX/")) return null;
  const base = name.split("/").pop() ?? "";
  if (base.startsWith(".")) return null;
  return mimeFromName(base);
}

export async function runZipImport(ctx: ImportContext) {
  const { key } = ctx.imp.params as { key: string };
  const dir = await mkdtemp(join(tmpdir(), "spottie-zip-"));
  const path = join(dir, "upload.zip");
  try {
    // yauzl needs random access, so spool the archive to disk first.
    await pipeline(await getStream(key), createWriteStream(path));
    await importZipFile(ctx, path);
    await deleteKeys([key]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Import every image inside a zip on local disk (zip uploads, Dropbox folders). */
export async function importZipFile(ctx: ImportContext, path: string) {
  {
    const countZip = await openZip(path);
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      countZip.on("entry", (e: Entry) => {
        if (isImageEntry(e)) total++;
        countZip.readEntry();
      });
      countZip.on("end", resolve);
      countZip.on("error", reject);
      countZip.readEntry();
    });
    await ctx.progress({ total });

    const zip = await openZip(path);
    await new Promise<void>((resolve, reject) => {
      zip.on("entry", async (entry: Entry) => {
        try {
          const mime = isImageEntry(entry);
          if (mime) {
            if (entry.uncompressedSize > ctx.maxPhotoBytes) await ctx.progress({ failed: 1 });
            else if (!ctx.reserve()) await ctx.progress({ skipped: 1 });
            else {
              const body = await readEntry(zip, entry);
              try {
                await ctx.ingest({ name: entry.fileName, mimeType: mime, body });
                await ctx.progress({ imported: 1 });
              } catch (e) {
                if (!(e instanceof StorageFullError)) throw e;
                ctx.release();
                await ctx.progress({ skipped: 1 });
              }
            }
          }
          zip.readEntry();
        } catch (err) {
          reject(err);
        }
      });
      zip.on("end", resolve);
      zip.on("error", reject);
      zip.readEntry();
    });
  }
}
