import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { AlbumDto, ImportDto, MeDto, PhotoDto, PhotoSort } from "@spottie/shared";
import { api, ApiError } from "./api";

/**
 * Image URLs are signed for 15 to 20 minutes (apps/api/src/lib/storage.ts), so queries that carry them refetch
 * at least this often, or lazy-loaded images further down a long-open page would hit expired links.
 */
export const URL_REFRESH_MS = 10 * 60_000;

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<MeDto>("/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 30_000,
  });
}

export function useAlbums() {
  return useQuery({
    queryKey: ["albums"],
    queryFn: () => api<AlbumDto[]>("/albums"),
    refetchInterval: (q) => (q.state.data?.some((a) => a.stats.processing > 0) ? 4000 : URL_REFRESH_MS),
  });
}

export function useAlbum(id: string) {
  return useQuery({
    queryKey: ["album", id],
    queryFn: () => api<AlbumDto>(`/albums/${id}`),
    refetchInterval: (q) => (q.state.data?.stats.processing ? 2500 : URL_REFRESH_MS),
  });
}

export type PhotoFilter = "all" | "issues";

/** `version` changes whenever the album's stats do, so the grid refetches after processing. */
export function usePhotos(albumId: string, filter: PhotoFilter, sort: PhotoSort, limit: number, processing: boolean, version: string) {
  return useQuery({
    queryKey: ["photos", albumId, filter, sort, limit, version],
    queryFn: () =>
      api<{ total: number; photos: PhotoDto[] }>(`/albums/${albumId}/photos?limit=${limit}&sort=${sort}${filter === "issues" ? "&status=issues" : ""}`),
    refetchInterval: processing ? 3000 : URL_REFRESH_MS,
    placeholderData: (prev) => prev,
  });
}

/**
 * When imports bring in photos, refetch the albums and their photos: an album that had no photos when the
 * import started is not polling, so without this the new photos only appear after a reload.
 */
function useRefreshOnImport(imports: ImportDto[] | undefined) {
  const qc = useQueryClient();
  const progress = imports?.map((i) => `${i.id}:${i.status}:${i.imported}`).join("|");
  useEffect(() => {
    if (progress === undefined) return;
    qc.invalidateQueries({ queryKey: ["albums"] });
    qc.invalidateQueries({ queryKey: ["album"] });
    qc.invalidateQueries({ queryKey: ["photos"] });
    qc.invalidateQueries({ queryKey: ["me"] }); // storage used
  }, [progress, qc]);
}

export function useImports(albumId: string) {
  const query = useQuery({
    queryKey: ["imports", albumId],
    queryFn: () => api<ImportDto[]>(`/albums/${albumId}/imports`),
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === "QUEUED" || i.status === "RUNNING") ? 2000 : false),
  });
  useRefreshOnImport(query.data);
  return query;
}

export type RecentImport = ImportDto & { albumId: string; albumName: string };

export function useRecentImports() {
  const query = useQuery({
    queryKey: ["imports", "recent"],
    queryFn: () => api<RecentImport[]>("/imports"),
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === "QUEUED" || i.status === "RUNNING") ? 3000 : false),
  });
  useRefreshOnImport(query.data);
  return query;
}
