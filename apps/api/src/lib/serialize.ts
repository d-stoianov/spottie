import type { Album, Import, Photo } from "@spottie/db";
import type { AlbumDto, AlbumStats, ImportDto, PhotoDto } from "@spottie/shared";
import type { ResolvedCover } from "./albums";
import { presignGet } from "./storage";

export async function photoDto(p: Photo): Promise<PhotoDto> {
  const [url, thumbUrl] = await Promise.all([
    presignGet(p.storageKey),
    p.thumbKey ? presignGet(p.thumbKey) : null,
  ]);
  return {
    id: p.id,
    albumId: p.albumId,
    originalName: p.originalName,
    status: p.status,
    faceCount: p.faceCount,
    width: p.width,
    height: p.height,
    size: p.size,
    url,
    thumbUrl: thumbUrl ?? url,
    error: p.error,
    createdAt: p.createdAt.toISOString(),
    takenAt: p.takenAt?.toISOString() ?? null,
  };
}

export async function albumDto(a: Album, stats: AlbumStats, cover: ResolvedCover | null): Promise<AlbumDto> {
  return {
    id: a.id,
    slug: a.slug,
    name: a.name,
    description: a.description,
    eventDate: a.eventDate?.toISOString() ?? null,
    isPublic: a.isPublic,
    guestBrowse: a.guestBrowse,
    matchThreshold: a.matchThreshold,
    matchCount: a.matchCount,
    downloadCount: a.downloadCount,
    coverUrl: cover ? await presignGet(cover.key) : null,
    coverSource: cover?.source ?? null,
    bannerUrl: cover ? await presignGet(cover.fullKey) : null,
    coverPhotoId: a.coverPhotoId,
    createdAt: a.createdAt.toISOString(),
    stats,
  };
}

export function importDto(i: Import): ImportDto {
  return {
    id: i.id,
    source: i.source,
    status: i.status,
    label: i.label,
    total: i.total,
    imported: i.imported,
    skipped: i.skipped,
    failed: i.failed,
    error: i.error,
    createdAt: i.createdAt.toISOString(),
    finishedAt: i.finishedAt?.toISOString() ?? null,
  };
}
