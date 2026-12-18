import type { Album, Import, Photo } from "@spotme/db";
import type { AlbumDto, AlbumStats, ImportDto, PhotoDto } from "@spotme/shared";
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
  };
}

export async function albumDto(a: Album, stats: AlbumStats, cover: Photo | null): Promise<AlbumDto> {
  return {
    id: a.id,
    slug: a.slug,
    name: a.name,
    description: a.description,
    eventDate: a.eventDate?.toISOString() ?? null,
    isPublic: a.isPublic,
    matchThreshold: a.matchThreshold,
    matchCount: a.matchCount,
    coverUrl: cover ? await presignGet(cover.thumbKey ?? cover.storageKey) : null,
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
