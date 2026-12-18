import { prisma, type Album } from "@spottie/db";
import { QUEUES, enqueue } from "./jobs";
import { copyObject, keys, listKeys } from "./storage";

/**
 * Sample photos for the "Try it free" demo album: one rooftop party shoot where the same
 * people recur, in the brand's warm palette. Source files and licenses:
 * apps/api/seed/first-event (SOURCES.md). Upload them to the bucket once with
 * `pnpm --filter @spottie/api samples:upload`; until then demo albums simply start empty.
 */
export const SAMPLE_PREFIX = "samples/first-event/";
export const SAMPLE_COVER = "rooftop-table-selfie-01.jpg";

/**
 * Copy the sample set into an album (server-side copies, no re-upload), set the cover and
 * queue face scanning. Returns the updated album, or null when no samples are in the bucket.
 */
export async function seedSampleAlbum(albumId: string): Promise<Album | null> {
  const samples = (await listKeys(SAMPLE_PREFIX).catch(() => [])).filter((o) => o.key.endsWith(".jpg"));
  if (!samples.length) return null;

  const created: string[] = [];
  let coverKey: string | null = null;
  // Sorted by name so the album reads in shoot order.
  for (const { key, size } of samples.sort((a, b) => a.key.localeCompare(b.key))) {
    const name = key.slice(SAMPLE_PREFIX.length);
    const id = crypto.randomUUID();
    const storageKey = keys.photo(albumId, id, ".jpg");
    await copyObject(key, storageKey);
    await prisma.photo.create({ data: { id, albumId, storageKey, originalName: name, mimeType: "image/jpeg", size, status: "QUEUED" } });
    created.push(id);
    if (name === SAMPLE_COVER) {
      coverKey = keys.cover(albumId, "sample", ".jpg");
      await copyObject(key, coverKey);
    }
  }
  await enqueue(QUEUES.faceProcess, created.map((photoId) => ({ photoId })));
  return prisma.album.update({ where: { id: albumId }, data: { coverKey, coverPhotoId: null } });
}
