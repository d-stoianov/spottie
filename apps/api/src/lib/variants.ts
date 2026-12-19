import pLimit from "p-limit";
import sharp from "sharp";
import type { Photo } from "@spottie/db";
import { getStream, head, putObject } from "./storage";

/**
 * Display sizes for guest galleries, made on first request and stored next to the photo:
 * "s" (~360px, from the 800px thumbnail) for dense grids, "l" (2048px) for the full-screen
 * viewer, so guests never download the multi-megabyte original just to look.
 */
export type VariantSize = "s" | "l";
const SPEC: Record<VariantSize, { side: number; quality: number }> = { s: { side: 360, quality: 72 }, l: { side: 2048, quality: 82 } };

export const variantKey = (p: Pick<Photo, "albumId" | "id">, size: VariantSize) => `albums/${p.albumId}/variants/${p.id}-${size}.webp`;

const limit = pLimit(3); // resizing is CPU work on the API server
const inFlight = new Map<string, Promise<string>>();
/**
 * Variants known to be in storage, so a gallery of hundreds of tiles doesn't cost a storage HEAD per tile
 * on every visit. Bounded: the oldest entries go first (a Map keeps insertion order). Deleting a photo
 * removes its variants with the album prefix; a stale entry then only yields a broken redirect for a photo
 * that no longer exists, which the access check in front of this already refuses.
 */
const known = new Set<string>();
const KNOWN_MAX = 50_000;
function remember(key: string) {
  known.add(key);
  if (known.size > KNOWN_MAX) known.delete(known.values().next().value!);
}

async function read(key: string) {
  const chunks: Buffer[] = [];
  for await (const c of await getStream(key)) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

async function render(source: Buffer, size: VariantSize) {
  const { side, quality } = SPEC[size];
  return sharp(source, { failOn: "none" }).rotate().resize(side, side, { fit: "inside", withoutEnlargement: true }).webp({ quality }).toBuffer();
}

/** The storage key of a display size, generating and storing it on first use. */
export function ensureVariant(photo: Pick<Photo, "albumId" | "id" | "storageKey" | "thumbKey">, size: VariantSize): Promise<string> {
  const key = variantKey(photo, size);
  if (known.has(key)) return Promise.resolve(key);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const job = (async () => {
    if (await head(key)) {
      remember(key);
      return key;
    }
    return limit(async () => {
      let out: Buffer;
      try {
        // Small from the thumbnail (cheap); large from the original.
        out = await render(await read(size === "s" ? (photo.thumbKey ?? photo.storageKey) : photo.storageKey), size);
      } catch {
        // E.g. a HEIC original the image library can't decode: fall back to the thumbnail.
        if (!photo.thumbKey) throw new Error("No image to resize");
        out = await render(await read(photo.thumbKey), size);
      }
      await putObject(key, out, "image/webp");
      remember(key);
      return key;
    });
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}
