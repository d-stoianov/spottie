import { prisma, type Album, type Photo } from "@spotme/db";
import { PLAN_LIMITS, planTier, type AlbumStats } from "@spotme/shared";
import { HTTPException } from "hono/http-exception";
import type { SessionUser } from "../auth";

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
    throw new HTTPException(402, {
      message: owner.isAnonymous
        ? `The demo is limited to ${limit} photos. Create a free account to add more.`
        : `Your plan allows ${limit} photos per album (${used} used).`,
    });
  }
  return limit - used;
}

export async function statsFor(albumIds: string[]): Promise<Map<string, AlbumStats>> {
  const empty = (): AlbumStats => ({ total: 0, ready: 0, processing: 0, noFaces: 0, failed: 0, duplicates: 0, faces: 0 });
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
  }
  return map;
}

export async function coversFor(albums: Album[]): Promise<Map<string, Photo | null>> {
  const map = new Map<string, Photo | null>();
  await Promise.all(
    albums.map(async (a) => {
      const cover = a.coverPhotoId
        ? await prisma.photo.findUnique({ where: { id: a.coverPhotoId } })
        : await prisma.photo.findFirst({ where: { albumId: a.id, status: "READY" }, orderBy: { createdAt: "asc" } });
      map.set(a.id, cover);
    }),
  );
  return map;
}
