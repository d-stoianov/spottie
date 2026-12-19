import { prisma, type Album, type Photo } from "@spottie/db";
import { DEMO_SAMPLE_PHOTOS, PLAN_LIMITS, planTier, storageBytesLimit, type AlbumStats } from "@spottie/shared";
import { HTTPException } from "hono/http-exception";
import type { SessionUser } from "../auth";
import { AppError } from "./errors";

export async function ownedAlbum(user: SessionUser, albumId: string): Promise<Album> {
  const album = await prisma.album.findUnique({ where: { id: albumId } });
  if (!album || album.ownerId !== user.id) throw new HTTPException(404, { message: "Album not found" });
  return album;
}

export function limitsFor(user: { isAnonymous?: boolean | null; plan?: string | null }) {
  return PLAN_LIMITS[planTier(user)];
}

/** Photos that count against the plan: everything except duplicates. */
export function countedPhotos(albumId: string) {
  return prisma.photo.count({ where: { albumId, status: { not: "DUPLICATE" } } });
}

export async function assertPhotoCapacity(albumId: string, ownerId: string, adding: number) {
  const owner = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
  const limit = limitsFor(owner).photosPerAlbum;
  const used = await countedPhotos(albumId);
  if (used + adding > limit) {
    throw owner.isAnonymous
      ? new AppError(402, "DEMO_PHOTO_LIMIT", `The demo takes up to ${limit - DEMO_SAMPLE_PHOTOS} photos of your own. Create a free account to add more.`, {
          limit: limit - DEMO_SAMPLE_PHOTOS,
        })
      : new AppError(402, "PLAN_PHOTO_LIMIT", `Your plan allows ${limit} photos per album (${used} used).`, { limit, used });
  }
  return limit - used;
}

/** Bytes of photos stored across every album the user owns. */
export async function storageUsed(userId: string): Promise<number> {
  const [row] = await prisma.$queryRaw<{ used: bigint | null }[]>`
    SELECT SUM(p.size)::bigint AS used FROM photos p JOIN albums a ON a.id = p.album_id WHERE a.owner_id = ${userId}`;
  return Number(row?.used ?? 0);
}

/** The account's storage: its plan's, plus extra 100 GB blocks while on Pro. */
export function storageLimit(user: { isAnonymous?: boolean | null; plan?: string | null; extraStorageBlocks?: number | null }) {
  return storageBytesLimit(limitsFor(user), planTier(user) === "PRO" ? (user.extraStorageBlocks ?? 0) : 0);
}

const gb = (bytes: number) => Math.round((bytes / 1024 ** 3) * 10) / 10;

/** Refuse new photos that would not fit in the owner's storage. */
export async function assertStorage(ownerId: string, adding: number) {
  const owner = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
  const [used, limit] = [await storageUsed(ownerId), storageLimit(owner)];
  if (used + adding > limit)
    throw new AppError(413, "STORAGE_FULL", `Your storage is full (${gb(used)} of ${gb(limit)} GB).`, { used: gb(used), limit: gb(limit) });
}

export async function statsFor(albumIds: string[]): Promise<Map<string, AlbumStats>> {
  const empty = (): AlbumStats => ({ total: 0, ready: 0, processing: 0, noFaces: 0, failed: 0, duplicates: 0, flagged: 0, faces: 0 });
  const map = new Map(albumIds.map((id) => [id, empty()]));
  if (!albumIds.length) return map;
  const groups = await prisma.photo.groupBy({
    by: ["albumId", "status"],
    where: { albumId: { in: albumIds } },
    _count: { _all: true },
    _sum: { faceCount: true },
  });
  for (const g of groups) {
    const s = map.get(g.albumId)!;
    const n = g._count._all;
    if (g.status === "PENDING_UPLOAD") continue;
    s.total += n;
    s.faces += g._sum.faceCount ?? 0;
    if (g.status === "READY") s.ready += n;
    else if (g.status === "QUEUED" || g.status === "PROCESSING") s.processing += n;
    else if (g.status === "NO_FACES") s.noFaces += n;
    else if (g.status === "FAILED") s.failed += n;
    else if (g.status === "DUPLICATE") s.duplicates += n;
    else if (g.status === "NSFW") s.flagged += n;
  }
  return map;
}

export interface ResolvedCover {
  /** Storage key to show (thumbnail for album photos, the file itself for uploads). */
  key: string;
  /** Full-resolution key, for banners and the QR poster. */
  fullKey: string;
  source: "upload" | "photo" | "auto";
}

/** Cover order: uploaded image, then the chosen photo, then the album's first processed photo. */
export async function coversFor(albums: Album[]): Promise<Map<string, ResolvedCover | null>> {
  const map = new Map<string, ResolvedCover | null>();
  await Promise.all(
    albums.map(async (a) => {
      if (a.coverKey) return void map.set(a.id, { key: a.coverKey, fullKey: a.coverKey, source: "upload" });
      const chosen = a.coverPhotoId ? await prisma.photo.findUnique({ where: { id: a.coverPhotoId } }) : null;
      const photo =
        chosen?.status === "READY"
          ? chosen
          : await prisma.photo.findFirst({ where: { albumId: a.id, status: "READY" }, orderBy: { createdAt: "asc" } });
      map.set(a.id, photo ? { key: photo.thumbKey ?? photo.storageKey, fullKey: photo.storageKey, source: chosen?.status === "READY" ? "photo" : "auto" } : null);
    }),
  );
  return map;
}
