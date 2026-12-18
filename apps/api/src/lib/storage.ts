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
import type { Readable } from "node:stream";
import { env } from "../env";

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

export const s3 = client(env.S3_ENDPOINT);
const signer = env.S3_PUBLIC_ENDPOINT ? client(env.S3_PUBLIC_ENDPOINT) : s3;
const Bucket = env.S3_BUCKET;

export const keys = {
  photo: (albumId: string, photoId: string, ext: string) => `albums/${albumId}/photos/${photoId}${ext}`,
  albumPrefix: (albumId: string) => `albums/${albumId}/`,
  cover: (albumId: string, id: string, ext: string) => `albums/${albumId}/cover-${id}${ext}`,
  importUpload: (userId: string, id: string) => `imports/${userId}/${id}.zip`,
};

export function presignPut(key: string, contentType: string, expiresIn = 3600) {
  return getSignedUrl(signer, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), { expiresIn });
}

// Railway buckets are private; every image is served through a presigned GET.
export function presignGet(key: string, opts: { expiresIn?: number; downloadName?: string } = {}) {
  return getSignedUrl(
    signer,
    new GetObjectCommand({
      Bucket,
      Key: key,
      ResponseContentDisposition: opts.downloadName
        ? `attachment; filename="${opts.downloadName.replace(/"/g, "")}"`
        : undefined,
    }),
    { expiresIn: opts.expiresIn ?? 6 * 3600 },
  );
}

export async function head(key: string) {
  try {
    const res = await s3.send(new HeadObjectCommand({ Bucket, Key: key }));
    return { size: res.ContentLength ?? 0, contentType: res.ContentType };
  } catch {
    return null;
  }
}

export async function getStream(key: string) {
  const res = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
  return res.Body as Readable;
}

export async function putObject(key: string, body: Buffer | Readable, contentType: string) {
  // lib-storage handles streams of unknown length with multipart uploads.
  await new Upload({ client: s3, params: { Bucket, Key: key, Body: body, ContentType: contentType } }).done();
}

export async function deleteKeys(list: string[]) {
  for (let i = 0; i < list.length; i += 1000) {
    const chunk = list.slice(i, i + 1000);
    if (!chunk.length) continue;
    await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true } }));
  }
}

export async function listKeys(prefix: string) {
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
  await s3.send(new CopyObjectCommand({ Bucket, CopySource: `${Bucket}/${from.split("/").map(encodeURIComponent).join("/")}`, Key: to }));
}

export async function deletePrefix(prefix: string) {
  let token: string | undefined;
  do {
    const res = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken: token }));
    await deleteKeys((res.Contents ?? []).map((o) => o.Key!).filter(Boolean));
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
}

export async function configureCors(origins: string[]) {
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
};

export function extFor(mime: string) {
  return EXT[mime] ?? "";
}

export function mimeFromName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return (
    { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" }[
      ext
    ] ?? null
  );
}
