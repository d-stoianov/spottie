import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { stream } from "hono/streaming";
import archiver from "archiver";
import { once } from "node:events";
import { prisma } from "@spottie/db";
import type { Photo } from "@spottie/db";
import { answerMaybeSchema, type MatchDto, type MatchPhotoDto, type PublicAlbumDto, type PublicPhotosDto } from "@spottie/shared";
import { coversFor } from "../lib/albums";
import { AppError } from "../lib/errors";
import { googleEnabled } from "../env";
import { answerMaybe, embedSelfie, findMatches, type MatchResult } from "../lib/match";
import { albumOgImage, albumPreview } from "../lib/og";
import { getStream, presignGet } from "../lib/storage";
import { ensureVariant, type VariantSize } from "../lib/variants";
import type { AppEnv } from "./context";
import { parse } from "./validate";

async function publicAlbum(slug: string) {
  const album = await prisma.album.findUnique({ where: { slug } });
  if (!album || !album.isPublic) throw new AppError(404, "ALBUM_NOT_FOUND", "Album not found");
  return album;
}

/** An album whose creator lets guests browse and download every photo. */
async function browsableAlbum(slug: string) {
  const album = await publicAlbum(slug);
  if (!album.guestBrowse) throw new AppError(403, "ALBUM_BROWSE_OFF", "The album's creator hasn't shared all photos");
  return album;
}

/** Photos a guest may see: processed, not duplicates or hidden by the content filter. In event order. */
const visible = (albumId: string) => ({ albumId, status: { in: ["READY" as const, "NO_FACES" as const] } });
const eventOrder = [{ takenAt: { sort: "asc" as const, nulls: "last" as const } }, { createdAt: "asc" as const }, { id: "asc" as const }];
const BROWSE_PAGE = 60;

/** Stream photos as a zip ("store": JPEGs are already compressed, so it stays fast). */
function zipResponse(c: Context<AppEnv>, album: { id: string; name: string }, photos: Pick<Photo, "storageKey" | "originalName">[]) {
  const albumName = album.name;
  void countDownloads(album.id, photos.length);
  const filename = `${albumName.replace(/[^\w\- ]+/g, "").trim() || "photos"} - spottie.zip`;
  c.header("Content-Type", "application/zip");
  c.header("Content-Disposition", `attachment; filename="${filename}"`);
  return stream(c, async (out) => {
    const zip = archiver("zip", { store: true });
    zip.on("data", (chunk: Buffer) => void out.write(chunk));
    const done = once(zip, "end");
    const used = new Set<string>();
    for (const photo of photos) {
      let name = photo.originalName;
      for (let i = 2; used.has(name); i++) name = photo.originalName.replace(/(\.\w+)?$/, ` (${i})$1`);
      used.add(name);
      zip.append(await getStream(photo.storageKey), { name });
      await once(zip, "entry");
    }
    await zip.finalize();
    await done;
  });
}

/** Count photos guests download, for the album's stats. Never blocks or fails a download. */
function countDownloads(albumId: string, n: number) {
  return prisma.album.update({ where: { id: albumId }, data: { downloadCount: { increment: n } } }).catch(() => undefined);
}

async function presignMatchPhoto(photo: Photo, score: number): Promise<MatchPhotoDto> {
  return {
    id: photo.id,
    url: await presignGet(photo.storageKey, { downloadName: photo.originalName }),
    thumbUrl: await presignGet(photo.thumbKey ?? photo.storageKey),
    width: photo.width,
    height: photo.height,
    score,
    takenAt: photo.takenAt?.toISOString() ?? null,
    name: photo.originalName,
    size: photo.size,
  };
}

async function loadMatch(id: string) {
  const match = await prisma.matchSession.findUnique({ where: { id }, include: { album: true } });
  if (!match || !match.album.isPublic) throw new HTTPException(404, { message: "Match not found" });
  const results = (match.results as unknown as MatchResult[]).filter((r) => !r.rejected);
  const photos = await prisma.photo.findMany({ where: { id: { in: results.map((r) => r.photoId) }, status: "READY" } });
  const byId = new Map(photos.map((p) => [p.id, p]));
  return { match, ranked: results.flatMap((r) => (byId.has(r.photoId) ? [{ ...r, photo: byId.get(r.photoId)! }] : [])) };
}

/**
 * A photo a guest may see: processed, in a public album, and either in the guest's own results
 * (?m=matchId) or in an album whose creator lets guests browse everything. Else 404.
 */
async function guestPhoto(id: string, matchId: string | undefined) {
  const photo = /^[0-9a-f-]{36}$/i.test(id) ? await prisma.photo.findUnique({ where: { id }, include: { album: true } }) : null;
  if (!photo || !photo.album.isPublic || !["READY", "NO_FACES"].includes(photo.status)) throw new HTTPException(404, { message: "Photo not found" });
  let allowed = photo.album.guestBrowse;
  if (!allowed && matchId) {
    const match = await prisma.matchSession.findUnique({ where: { id: matchId } });
    allowed = !!match && match.albumId === photo.albumId && (match.results as unknown as MatchResult[]).some((r) => r.photoId === photo.id && !r.rejected);
  }
  if (!allowed) throw new HTTPException(404, { message: "Photo not found" });
  return photo;
}

async function matchDto(id: string): Promise<MatchDto> {
  const { match, ranked } = await loadMatch(id);
  const dto = ({ photo, score }: (typeof ranked)[number]) => presignMatchPhoto(photo, score);
  const sure = ranked.filter((r) => !r.maybe);
  return {
    id: match.id,
    albumSlug: match.album.slug,
    createdAt: match.createdAt.toISOString(),
    total: sure.length,
    photos: await Promise.all(sure.map(dto)),
    maybe: await Promise.all(ranked.filter((r) => r.maybe).map(dto)),
  };
}

export const publicRoutes = new Hono<AppEnv>()
  // What the sign-in page may offer before anyone is signed in (/me needs a session).
  .get("/auth-options", (c) => c.json({ google: googleEnabled }))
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
      guestBrowse: album.guestBrowse,
    };
    return c.json(body);
  })

  // Every photo, a page at a time (?cursor= is the offset), when the creator allows browsing.
  .get("/albums/:slug/photos", async (c) => {
    const album = await browsableAlbum(c.req.param("slug"));
    const skip = Math.max(0, Number(c.req.query("cursor")) || 0);
    const [total, photos] = await Promise.all([
      prisma.photo.count({ where: visible(album.id) }),
      prisma.photo.findMany({ where: visible(album.id), orderBy: eventOrder, skip, take: BROWSE_PAGE }),
    ]);
    const body: PublicPhotosDto = {
      total,
      nextCursor: skip + photos.length < total ? String(skip + photos.length) : null,
      photos: await Promise.all(
        photos.map(async (p) => ({
          id: p.id,
          url: await presignGet(p.storageKey, { downloadName: p.originalName }),
          thumbUrl: await presignGet(p.thumbKey ?? p.storageKey),
          width: p.width,
          height: p.height,
          takenAt: p.takenAt?.toISOString() ?? null,
          name: p.originalName,
          size: p.size,
        })),
      ),
    };
    return c.json(body);
  })

  .get("/albums/:slug/download", async (c) => {
    const album = await browsableAlbum(c.req.param("slug"));
    const photos = await prisma.photo.findMany({ where: visible(album.id), orderBy: eventOrder, select: { storageKey: true, originalName: true } });
    if (!photos.length) throw new HTTPException(404, { message: "No photos to download" });
    return zipResponse(c, album, photos);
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
    const maybe = results.filter((r) => r.maybe).length;
    const [match] = await prisma.$transaction([
      prisma.matchSession.create({ data: { albumId: album.id, results } }),
      prisma.album.update({ where: { id: album.id }, data: { matchCount: { increment: 1 } } }),
    ]);
    return c.json({ id: match.id, total: results.length - maybe, maybe }, 201);
  })

  .get("/matches/:id", async (c) => c.json(await matchDto(c.req.param("id"))))

  // "Is this you?" on a maybe-photo: "that's me" makes it a match and searches again with that face,
  // "not me" hides it. Answers the updated results.
  .post("/matches/:id/answer", async (c) => {
    const { photoId, isMe } = parse(answerMaybeSchema, await c.req.json());
    const match = await prisma.matchSession.findUnique({ where: { id: c.req.param("id") }, include: { album: true } });
    if (!match || !match.album.isPublic) throw new HTTPException(404, { message: "Match not found" });
    const results = await answerMaybe(match.albumId, match.results as unknown as MatchResult[], photoId, isMe, match.album.matchThreshold);
    await prisma.matchSession.update({ where: { id: match.id }, data: { results } });
    return c.json(await matchDto(match.id));
  })

  .get("/matches/:id/download", async (c) => {
    const { match, ranked } = await loadMatch(c.req.param("id"));
    // "Download all" takes the confident matches only; maybe-photos are downloaded one by one.
    const sure = ranked.filter((r) => !r.maybe);
    if (!sure.length) throw new HTTPException(404, { message: "No photos to download" });
    return zipResponse(c, match.album, sure.map((r) => r.photo));
  })

  // One photo, counted, then on to storage. Allowed for a photo in the guest's own results (?m=matchId),
  // or any photo when the album's creator lets guests browse everything.
  .get("/photos/:id/download", async (c) => {
    const photo = await guestPhoto(c.req.param("id"), c.req.query("m"));
    void countDownloads(photo.albumId, 1);
    return c.redirect(await presignGet(photo.storageKey, { downloadName: photo.originalName }), 302);
  })

  // Display sizes for the guest gallery (s: grid tile, l: viewer), same access rules as download.
  // Made on first request and stored; the redirect is cacheable for most of the signed URL's hour.
  .get("/photos/:id/img", async (c) => {
    const size: VariantSize = c.req.query("size") === "l" ? "l" : "s";
    const photo = await guestPhoto(c.req.param("id"), c.req.query("m"));
    const url = await presignGet(await ensureVariant(photo, size));
    c.header("Cache-Control", "private, max-age=3000");
    return c.redirect(url, 302);
  });
