import type { PlanLimits, PlanTier } from "./plans";

export type PhotoStatus =
  | "PENDING_UPLOAD"
  | "QUEUED"
  | "PROCESSING"
  | "READY"
  | "NO_FACES"
  | "DUPLICATE"
  | "FAILED";

export interface PhotoDto {
  id: string;
  albumId: string;
  originalName: string;
  status: PhotoStatus;
  faceCount: number;
  width: number | null;
  height: number | null;
  size: number;
  url: string;
  thumbUrl: string;
  error: string | null;
  createdAt: string;
}

export interface AlbumStats {
  total: number;
  ready: number;
  processing: number;
  noFaces: number;
  failed: number;
  duplicates: number;
  faces: number;
}

export interface AlbumDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  eventDate: string | null;
  isPublic: boolean;
  matchThreshold: number;
  matchCount: number;
  coverUrl: string | null;
  createdAt: string;
  stats: AlbumStats;
}

export interface PublicAlbumDto {
  slug: string;
  name: string;
  description: string | null;
  eventDate: string | null;
  coverUrl: string | null;
  photoCount: number;
  previews: string[];
}

export interface ImportDto {
  id: string;
  source: "ZIP" | "URLS" | "GOOGLE_DRIVE";
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  label: string | null;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface MatchPhotoDto {
  id: string;
  url: string;
  thumbUrl: string;
  width: number | null;
  height: number | null;
  score: number;
}

export interface MatchDto {
  id: string;
  albumSlug: string;
  createdAt: string;
  total: number;
  photos: MatchPhotoDto[];
}

export interface MeDto {
  id: string;
  name: string;
  email: string;
  isAnonymous: boolean;
  tier: PlanTier;
  limits: PlanLimits;
  googleDriveConnected: boolean;
  googleEnabled: boolean;
}

export interface PresignedUpload {
  photoId: string;
  url: string;
  headers: Record<string, string>;
}
