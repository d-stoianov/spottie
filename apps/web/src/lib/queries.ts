import { useQuery } from "@tanstack/react-query";
import type { AlbumDto, ImportDto, MeDto, PhotoDto, PhotoSort } from "@spottie/shared";
import { api, ApiError } from "./api";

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
    refetchInterval: (q) => (q.state.data?.some((a) => a.stats.processing > 0) ? 4000 : false),
  });
}

export function useAlbum(id: string) {
  return useQuery({
    queryKey: ["album", id],
    queryFn: () => api<AlbumDto>(`/albums/${id}`),
    refetchInterval: (q) => (q.state.data?.stats.processing ? 2500 : false),
  });
}

export type PhotoFilter = "all" | "issues";

/** `version` changes whenever the album's stats do, so the grid refetches after processing. */
export function usePhotos(albumId: string, filter: PhotoFilter, sort: PhotoSort, limit: number, processing: boolean, version: string) {
  return useQuery({
    queryKey: ["photos", albumId, filter, sort, limit, version],
    queryFn: () =>
      api<{ total: number; photos: PhotoDto[] }>(`/albums/${albumId}/photos?limit=${limit}&sort=${sort}${filter === "issues" ? "&status=issues" : ""}`),
    refetchInterval: processing ? 3000 : false,
    placeholderData: (prev) => prev,
  });
}

export function useImports(albumId: string) {
  return useQuery({
    queryKey: ["imports", albumId],
    queryFn: () => api<ImportDto[]>(`/albums/${albumId}/imports`),
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === "QUEUED" || i.status === "RUNNING") ? 2000 : false),
  });
}

export type RecentImport = ImportDto & { albumId: string; albumName: string };

export function useRecentImports() {
  return useQuery({
    queryKey: ["imports", "recent"],
    queryFn: () => api<RecentImport[]>("/imports"),
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === "QUEUED" || i.status === "RUNNING") ? 3000 : false),
  });
}
