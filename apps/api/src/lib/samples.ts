import pLimit from "p-limit";
import { prisma, type Album } from "@spottie/db";
import { QUEUES, enqueue } from "./jobs";
import { copyObject, keys, listKeys } from "./storage";

/**
 * Sample photos for the "Try it free" demo album: one rooftop party shoot where the same
 * people recur, in the brand's warm palette. Source files and licenses:
 * apps/api/seed/first-event (SOURCES.md). Upload them to the bucket once with
 * `pnpm --filter @spottie/api samples:upload`; until then demo albums simply start empty.
 *
 * Face scanning is expensive and gives the same result every time, so the set is scanned once,
 * into a hidden template album owned by a system user. Every demo album is then a copy of the
 * finished template (photos, thumbnails and face rows): no worker compute, ready instantly.
 */
export const SAMPLE_PREFIX = "samples/first-event/";
export const SAMPLE_COVER = "rooftop-table-selfie-01.jpg";

/** Owns the template album. Not anonymous (so the demo cleanup never touches it) and has no login. */
export const SAMPLES_USER_ID = "system-samples";
const TEMPLATE_NAME = "__sample-template:first-event";
const DONE = new Set(["READY", "NO_FACES", "DUPLICATE", "NSFW", "FAILED"]);

async function sampleFiles() {
  return (await listKeys(SAMPLE_PREFIX).catch(() => []))
    .filter((o) => o.key.endsWith(".jpg"))
    .sort((a, b) => a.key.localeCompare(b.key)); // shoot order
}

/** Copy the raw sample set into an album and queue face scanning (the original, compute-heavy path). */
async function copyAndScan(albumId: string, samples: { key: string; size: number }[]) {
  const created: string[] = [];
  for (const { key, size } of samples) {
    const name = key.slice(SAMPLE_PREFIX.length);
    const id = crypto.randomUUID();
    const storageKey = keys.photo(albumId, id, ".jpg");
    await copyObject(key, storageKey);
    await prisma.photo.create({ data: { id, albumId, storageKey, originalName: name, mimeType: "image/jpeg", size, status: "QUEUED" } });
    created.push(id);
  }
  await enqueue(QUEUES.faceProcess, created.map((photoId) => ({ photoId })));
}

/** The scanned template album id, or null while it is missing or still scanning (it gets started here). */
async function readyTemplate(samples: { key: string; size: number }[]): Promise<string | null> {
  const existing = await prisma.album.findFirst({ where: { ownerId: SAMPLES_USER_ID, name: TEMPLATE_NAME }, select: { id: true } });
  if (!existing) {
    await prisma.user.upsert({
      where: { id: SAMPLES_USER_ID },
      update: {},
      create: { id: SAMPLES_USER_ID, name: "spottie samples", email: "samples@system.spottie.internal", emailVerified: true },
    });
    const album = await prisma.album.create({
      data: { ownerId: SAMPLES_USER_ID, name: TEMPLATE_NAME, slug: `sample-template-${crypto.randomUUID().slice(0, 8)}`, isPublic: false },
    });
    await copyAndScan(album.id, samples);
    console.info(`[samples] scanning the sample template once (album ${album.id})`);
    return null;
  }
  const photos = await prisma.photo.findMany({ where: { albumId: existing.id }, select: { status: true } });
  return photos.length >= samples.length && photos.every((p) => DONE.has(p.status)) ? existing.id : null;
}

/** Copy the finished template into an album: files, thumbnails, photo rows and face embeddings. */
async function cloneTemplate(templateId: string, albumId: string) {
  const photos = await prisma.photo.findMany({ where: { albumId: templateId }, orderBy: { createdAt: "asc" } });
  const limit = pLimit(6);
  await Promise.all(
    photos.map((p) =>
      limit(async () => {
        const id = crypto.randomUUID();
        const rekey = (key: string) => key.replace(`albums/${templateId}/`, `albums/${albumId}/`).replace(p.id, id);
        const storageKey = rekey(p.storageKey);
        const thumbKey = p.thumbKey ? rekey(p.thumbKey) : null;
        await copyObject(p.storageKey, storageKey);
        if (p.thumbKey && thumbKey) await copyObject(p.thumbKey, thumbKey);
        const { id: _id, albumId: _album, importId: _import, storageKey: _s, thumbKey: _t, createdAt: _c, updatedAt: _u, ...rest } = p;
        await prisma.photo.create({ data: { ...rest, id, albumId, storageKey, thumbKey } });
        // Embeddings are a pgvector column Prisma can't read: copy the rows in SQL.
        await prisma.$executeRaw`
          INSERT INTO faces (photo_id, album_id, bbox, det_score, embedding)
          SELECT ${id}::uuid, ${albumId}, bbox, det_score, embedding FROM faces WHERE photo_id = ${p.id}::uuid`;
      }),
    ),
  );
}

/**
 * Fill a demo album with the sample set and set its cover. Uses the scanned template when it's
 * ready, otherwise copies and scans (the first demos only). Returns the updated album, or null
 * when no samples are in the bucket.
 */
export async function seedSampleAlbum(albumId: string): Promise<Album | null> {
  const samples = await sampleFiles();
  if (!samples.length) return null;

  const templateId = await readyTemplate(samples);
  if (templateId) await cloneTemplate(templateId, albumId);
  else await copyAndScan(albumId, samples);

  const cover = samples.find((s) => s.key.endsWith(`/${SAMPLE_COVER}`));
  let coverKey: string | null = null;
  if (cover) {
    coverKey = keys.cover(albumId, "sample", ".jpg");
    await copyObject(cover.key, coverKey);
  }
  return prisma.album.update({ where: { id: albumId }, data: { coverKey, coverPhotoId: null } });
}
