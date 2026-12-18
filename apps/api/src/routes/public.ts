import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { stream } from "hono/streaming";
import archiver from "archiver";
import { once } from "node:events";
import { prisma } from "@spottie/db";
import type { MatchDto, PublicAlbumDto } from "@spottie/shared";
import { coversFor } from "../lib/albums";
import { AppError } from "../lib/errors";
import { embedSelfie, findMatches } from "../lib/match";
import { albumOgImage, albumPreview } from "../lib/og";
import { getStream, presignGet } from "../lib/storage";
import type { AppEnv } from "./context";

async function publicAlbum(slug: string) {
  const album = await prisma.album.findUnique({ where: { slug } });
  if (!album || !album.isPublic) throw new AppError(404, "ALBUM_NOT_FOUND", "Album not found");
  return album;
}

async function loadMatch(id: string) {
  const match = await prisma.matchSession.findUnique({ where: { id }, include: { album: true } });
  if (!match || !match.album.isPublic) throw new HTTPException(404, { message: "Match not found" });
  const results = match.results as { photoId: string; score: number }[];
  const photos = await prisma.photo.findMany({ where: { id: { in: results.map((r) => r.photoId) }, status: "READY" } });
  const byId = new Map(photos.map((p) => [p.id, p]));
  return { match, ranked: results.flatMap((r) => (byId.has(r.photoId) ? [{ ...r, photo: byId.get(r.photoId)! }] : [])) };
}

export const publicRoutes = new Hono<AppEnv>()
  // Link previews for /a/<slug>[/…] (the webapp's Caddy proxies link-preview crawlers here).
  // (/:slug/* also matches /:slug in Hono, so one route covers the album and its result pages.)
  .get("/og/a/:slug/*", async (c) => {
    const slug = c.req.param("slug");
    const album = await prisma.album.findUnique({ where: { slug } });
    const photoCount = album?.isPublic ? await prisma.photo.count({ where: { albumId: album.id, status: { in: ["READY", "NO_FACES"] } } }) : 0;
    c.header("Cache-Control", "public, max-age=600");
    return c.html(await albumPreview(slug, album, photoCount));
  })
  .get("/albums/:slug/og.jpg", async (c) => {
    const album = await publicAlbum(c.req.param("slug"));
    const jpg = await albumOgImage(album);
    if (!jpg) throw new HTTPException(404, { message: "No cover" });
    c.header("Content-Type", "image/jpeg");
    c.header("Cache-Control", "public, max-age=86400");
    return c.body(new Uint8Array(jpg));
  })
  .get("/albums/:slug", async (c) => {
    const album = await publicAlbum(c.req.param("slug"));
    const [photoCount, previews, cover] = await Promise.all([
      prisma.photo.count({ where: { albumId: album.id, status: { in: ["READY", "NO_FACES"] } } }),
      prisma.$queryRaw<{ storage_key: string; thumb_key: string | null }[]>`
        SELECT storage_key, thumb_key FROM photos
        WHERE album_id = ${album.id} AND status = 'READY' ORDER BY random() LIMIT 12`,
      coversFor([album]).then((m) => m.get(album.id) ?? null),
    ]);
    const body: PublicAlbumDto = {
      slug: album.slug,
      name: album.name,
      description: album.description,
      eventDate: album.eventDate?.toISOString() ?? null,
      coverUrl: cover ? await presignGet(cover.fullKey) : null,
      photoCount,
      previews: await Promise.all(previews.map((p) => presignGet(p.thumb_key ?? p.storage_key))),
    };
    return c.json(body);
  })

  // The selfie is only held in memory long enough to embed it; it is never stored.
  .post("/albums/:slug/match", async (c) => {
    const album = await publicAlbum(c.req.param("slug"));
    const form = await c.req.formData();
    const selfie = form.get("selfie");
    if (!(selfie instanceof Blob) || selfie.size === 0) throw new AppError(400, "SELFIE_MISSING", "Attach a selfie");
    if (selfie.size > 15 * 1024 * 1024) throw new AppError(413, "SELFIE_TOO_LARGE", "Selfie is too large");

    const embedding = await embedSelfie(selfie);
    const results = await findMatches(album.id, embedding, album.matchThreshold);
    const [match] = await prisma.$transaction([
      prisma.matchSession.create({ data: { albumId: album.id, results } }),
      prisma.album.update({ where: { id: album.id }, data: { matchCount: { increment: 1 } } }),
    ]);
    return c.json({ id: match.id, total: results.length }, 201);
  })

  .get("/matches/:id", async (c) => {
    const { match, ranked } = await loadMatch(c.req.param("id"));
    const body: MatchDto = {
      id: match.id,
      albumSlug: match.album.slug,
      createdAt: match.createdAt.toISOString(),
      total: ranked.length,
      photos: await Promise.all(
        ranked.map(async ({ photo, score }) => ({
          id: photo.id,
          url: await presignGet(photo.storageKey, { downloadName: photo.originalName }),
          thumbUrl: await presignGet(photo.thumbKey ?? photo.storageKey),
          width: photo.width,
          height: photo.height,
          score,
          takenAt: photo.takenAt?.toISOString() ?? null,
        })),
      ),
    };
    return c.json(body);
  })

  .get("/matches/:id/download", async (c) => {
    const { match, ranked } = await loadMatch(c.req.param("id"));
    if (!ranked.length) throw new HTTPException(404, { message: "No photos to download" });
    const filename = `${match.album.name.replace(/[^\w\- ]+/g, "").trim() || "photos"} - spottie.zip`;
    c.header("Content-Type", "application/zip");
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    return stream(c, async (out) => {
      // JPEGs are already compressed; "store" keeps the zip fast to build.
      const zip = archiver("zip", { store: true });
      zip.on("data", (chunk: Buffer) => void out.write(chunk));
      const done = once(zip, "end");
      const used = new Set<string>();
      for (const { photo } of ranked) {
        let name = photo.originalName;
        for (let i = 2; used.has(name); i++) name = photo.originalName.replace(/(\.\w+)?$/, ` (${i})$1`);
        used.add(name);
        zip.append(await getStream(photo.storageKey), { name });
        await once(zip, "entry");
      }
      await zip.finalize();
      await done;
    });
  });
