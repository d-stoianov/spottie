import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "../env";

/**
 * Storage has two drivers with one key layout (albums/<id>/photos/<photo>.jpg, …):
 * - "s3": the Railway Bucket in production (MinIO also works). Images go out as presigned URLs.
 * - "local": files under LOCAL_STORAGE_DIR (default .storage/ at the repo root, gitignored). "Presigned"
 *   URLs become signed /api/storage/<key> links served by routes/storage.ts through the app's /api proxy.
 * STORAGE_DRIVER picks one; without it, S3_ENDPOINT means s3 and anything else local.
 */
export const DRIVER: "local" | "s3" = env.STORAGE_DRIVER ?? (env.S3_ENDPOINT ? "s3" : "local");

function client(endpoint: string) {
  return new S3Client({
    endpoint,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    // Railway buckets and MinIO don't speak the newer default checksum headers
    // on presigned PUTs from browsers.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

function need(name: string, v: string | undefined) {
  if (!v) throw new Error(`${name} is required when STORAGE_DRIVER=s3`);
  return v;
}
export const s3 = (DRIVER === "s3" ? client(need("S3_ENDPOINT", env.S3_ENDPOINT)) : null) as S3Client;
const signer = DRIVER === "s3" && env.S3_PUBLIC_ENDPOINT ? client(env.S3_PUBLIC_ENDPOINT) : s3;
const Bucket = (DRIVER === "s3" ? need("S3_BUCKET", env.S3_BUCKET) : "") as string;

// ── Local driver ─────────────────────────────────────────────────────────────
/** The repo root (where pnpm-workspace.yaml is), so `.storage` means the same folder for the API and the worker. */
function repoRoot() {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    dir = dirname(dir);
  }
  return process.cwd();
}
export const LOCAL_ROOT = resolve(repoRoot(), env.LOCAL_STORAGE_DIR);

/** Absolute path for a key, refusing anything that would escape the storage folder. */
export function localPath(key: string) {
  const p = resolve(LOCAL_ROOT, key);
  if (!p.startsWith(LOCAL_ROOT + sep)) throw new Error(`Invalid storage key: ${key}`);
  return p;
}

const sign = (method: "GET" | "PUT", key: string, exp: number) =>
  createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${method}\n${key}\n${exp}`).digest("base64url");

/** Checks a signed local URL (expiry + HMAC over method, key and expiry). */
export function verifyLocal(method: "GET" | "PUT", key: string, exp: string | undefined, sig: string | undefined) {
  const e = Number(exp);
  if (!sig || !Number.isFinite(e) || e < Date.now() / 1000) return false;
  const want = Buffer.from(sign(method, key, e));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

function localUrl(method: "GET" | "PUT", key: string, expiresIn: number, extra: Record<string, string> = {}, from = Math.floor(Date.now() / 1000)) {
  const exp = from + expiresIn;
  const base = (env.STORAGE_PUBLIC_URL ?? env.APP_URL).replace(/\/$/, "");
  const q = new URLSearchParams({ exp: String(exp), sig: sign(method, key, exp), ...extra });
  return `${base}/api/storage/${key.split("/").map(encodeURIComponent).join("/")}?${q}`;
}

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: string[] = [];
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.isFile()) out.push(p);
  }
  return out;
}
const toKey = (p: string) => relative(LOCAL_ROOT, p).split(sep).join("/");

export const keys = {
  photo: (albumId: string, photoId: string, ext: string) => `albums/${albumId}/photos/${photoId}${ext}`,
  albumPrefix: (albumId: string) => `albums/${albumId}/`,
  cover: (albumId: string, id: string, ext: string) => `albums/${albumId}/cover-${id}${ext}`,
  importUpload: (userId: string, id: string) => `imports/${userId}/${id}.zip`,
};

export async function presignPut(key: string, contentType: string, expiresIn = 3600) {
  if (DRIVER === "local") return localUrl("PUT", key, expiresIn);
  return getSignedUrl(signer, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), { expiresIn });
}

// Railway buckets are private; every image is served through a presigned GET.
/**
 * Read URLs are short-lived, so a link copied out of the page (or from a guest's results) stops working
 * within minutes. They are signed as of the start of the current 5-minute window (and live that much longer),
 * so the same photo gets the same URL on every refetch within the window: the browser reuses its cached image
 * instead of reloading it (which showed as a blur-then-sharp flash whenever the photo list refetched).
 * The app refetches lists that carry URLs every 10 minutes (URL_REFRESH_MS in apps/webapp/src/lib/queries.ts).
 */
export const SIGN_WINDOW = 300;
/** How long a read URL lives past its sign window by default: 15 to 20 minutes in all. */
const READ_URL_TTL = 15 * 60;
const signedAt = () => Math.floor(Date.now() / 1000 / SIGN_WINDOW) * SIGN_WINDOW;
/**
 * The bucket sends no Cache-Control of its own, so browsers revalidated every image on each view. A URL is
 * handed out for one sign window only, so caching it for that long never shows a replaced file for more than
 * the window, and every image is fetched once per window at most.
 */
export const IMAGE_CACHE_CONTROL = `private, max-age=${SIGN_WINDOW}`;

export async function presignGet(key: string, opts: { expiresIn?: number; downloadName?: string } = {}) {
  const expiresIn = (opts.expiresIn ?? READ_URL_TTL) + SIGN_WINDOW;
  if (DRIVER === "local") return localUrl("GET", key, expiresIn, opts.downloadName ? { dl: opts.downloadName } : {}, signedAt());
  return getSignedUrl(
    signer,
    new GetObjectCommand({
      Bucket,
      Key: key,
      ResponseContentDisposition: opts.downloadName
        ? `attachment; filename="${opts.downloadName.replace(/"/g, "")}"`
        : undefined,
      ResponseCacheControl: IMAGE_CACHE_CONTROL,
    }),
    { expiresIn, signingDate: new Date(signedAt() * 1000) },
  );
}

export async function head(key: string) {
  if (DRIVER === "local") {
    const st = await stat(localPath(key)).catch(() => null);
    return st?.isFile() ? { size: st.size, contentType: mimeFromName(key) ?? undefined } : null;
  }
  try {
    const res = await s3.send(new HeadObjectCommand({ Bucket, Key: key }));
    return { size: res.ContentLength ?? 0, contentType: res.ContentType };
  } catch {
    return null;
  }
}

export async function getStream(key: string) {
  if (DRIVER === "local") {
    const p = localPath(key);
    if (!existsSync(p)) throw new Error(`No such key: ${key}`);
    return createReadStream(p);
  }
  const res = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
  return res.Body as Readable;
}

export async function putObject(key: string, body: Buffer | Readable, contentType: string) {
  if (DRIVER === "local") {
    const p = localPath(key);
    await mkdir(dirname(p), { recursive: true });
    await pipeline(Buffer.isBuffer(body) ? Readable.from([body]) : body, createWriteStream(p));
    return;
  }
  // lib-storage handles streams of unknown length with multipart uploads.
  await new Upload({ client: s3, params: { Bucket, Key: key, Body: body, ContentType: contentType } }).done();
}

export async function deleteKeys(list: string[]) {
  if (DRIVER === "local") {
    await Promise.all(list.map((k) => rm(localPath(k), { force: true })));
    return;
  }
  for (let i = 0; i < list.length; i += 1000) {
    const chunk = list.slice(i, i + 1000);
    if (!chunk.length) continue;
    await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true } }));
  }
}

export async function listKeys(prefix: string) {
  if (DRIVER === "local") {
    const files = (await walk(LOCAL_ROOT)).map((p) => ({ p, key: toKey(p) })).filter((f) => f.key.startsWith(prefix));
    return Promise.all(files.map(async (f) => ({ key: f.key, size: (await stat(f.p)).size })));
  }
  const out: { key: string; size: number }[] = [];
  let token: string | undefined;
  do {
    const res = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken: token }));
    for (const o of res.Contents ?? []) if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0 });
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return out;
}

/** Server-side copy inside the bucket (no download/upload round trip). */
export async function copyObject(from: string, to: string) {
  if (DRIVER === "local") {
    await mkdir(dirname(localPath(to)), { recursive: true });
    await copyFile(localPath(from), localPath(to));
    return;
  }
  await s3.send(new CopyObjectCommand({ Bucket, CopySource: `${Bucket}/${from.split("/").map(encodeURIComponent).join("/")}`, Key: to }));
}

export async function deletePrefix(prefix: string) {
  if (DRIVER === "local") {
    await deleteKeys((await listKeys(prefix)).map((o) => o.key));
    return;
  }
  let token: string | undefined;
  do {
    const res = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken: token }));
    await deleteKeys((res.Contents ?? []).map((o) => o.Key!).filter(Boolean));
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
}

export async function configureCors(origins: string[]) {
  if (DRIVER === "local") return; // same-origin through the app's /api proxy
  await s3.send(
    new PutBucketCorsCommand({
      Bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: origins,
            AllowedMethods: ["GET", "HEAD", "PUT"],
            AllowedHeaders: ["*"],
            ExposeHeaders: ["ETag"],
            MaxAgeSeconds: 3000,
          },
        ],
      },
    }),
  );
}

const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "application/zip": ".zip",
};

export function extFor(mime: string) {
  return EXT[mime] ?? "";
}

export function mimeFromName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return (
    { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", zip: "application/zip" }[
      ext
    ] ?? null
  );
}
