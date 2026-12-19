import type { PlanLimits, PlanTier } from "./plans";

export type PhotoStatus =
  | "PENDING_UPLOAD"
  | "QUEUED"
  | "PROCESSING"
  | "READY"
  | "NO_FACES"
  | "DUPLICATE"
  | "NSFW"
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
  /** Capture time: when the camera took the photo (EXIF DateTimeOriginal). Null when the file has no EXIF date. */
  takenAt: string | null;
}

/** Library order. "taken" sorts by capture time; photos without one go last, in upload order. */
export const PHOTO_SORTS = ["taken", "taken-desc", "uploaded"] as const;
export type PhotoSort = (typeof PHOTO_SORTS)[number];

export interface AlbumStats {
  total: number;
  ready: number;
  processing: number;
  noFaces: number;
  failed: number;
  duplicates: number;
  /** Hidden by the content filter. */
  flagged: number;
  faces: number;
}

export interface AlbumDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  eventDate: string | null;
  isPublic: boolean;
  /** Guests may browse and download all photos, not only their matches. */
  guestBrowse: boolean;
  matchThreshold: number;
  matchCount: number;
  /** Photos guests downloaded (each photo in a zip counts). */
  downloadCount: number;
  coverUrl: string | null;
  /** Where the cover comes from: an uploaded image, a chosen album photo, or the first photo. */
  coverSource: "upload" | "photo" | "auto" | null;
  /** Full-resolution cover, for the album banner and the QR poster. */
  bannerUrl: string | null;
  coverPhotoId: string | null;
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
  /** Guests may browse and download all photos (GET /public/albums/:slug/photos). */
  guestBrowse: boolean;
  /** "Download all" for every photo, when guestBrowse is on: one zip per part (…/download?part=1, 2, …). */
  downloadParts: ZipPartDto[];
}

/** One zip of a "download all": parts are capped by the album owner's plan (PLAN_LIMITS[tier].zipDownloadGb). */
export interface ZipPartDto {
  count: number;
  bytes: number;
}

/** Every photo of an album, for guests when the creator allows it. */
export interface PublicPhotosDto {
  total: number;
  photos: { id: string; url: string; thumbUrl: string; width: number | null; height: number | null; takenAt: string | null; name: string; size: number }[];
  nextCursor: string | null;
}

export interface ImportDto {
  id: string;
  source: "ZIP" | "URLS" | "GOOGLE_DRIVE" | "GOOGLE_PHOTOS" | "DROPBOX" | "ICLOUD";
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
  takenAt: string | null;
  /** Original file name and size in bytes, for the guest list view. */
  name: string;
  size: number;
}

export interface MatchDto {
  id: string;
  albumSlug: string;
  createdAt: string;
  /** Confident matches (score at or above the album's threshold). */
  total: number;
  photos: MatchPhotoDto[];
  /** Near misses just below the threshold, best first: shown apart as "maybe you?". */
  maybe: MatchPhotoDto[];
  /** "Download all" of the confident matches, one zip per part (…/download?part=1, 2, …). */
  downloadParts: ZipPartDto[];
}

export interface MeDto {
  id: string;
  name: string;
  email: string;
  isAnonymous: boolean;
  /** Profile photo: the uploaded one (signed URL) or the Google picture; null shows initials. */
  avatarUrl: string | null;
  tier: PlanTier;
  limits: PlanLimits;
  googleDriveConnected: boolean;
  googlePhotosConnected: boolean;
  googleEnabled: boolean;
  /** A Google account is linked: "Continue with Google" signs into this account. */
  googleLinked: boolean;
  /** Better Auth account id of the linked Google login (for unlinking). */
  googleAccountId: string | null;
  /** Has an email + password login, so Google can be unlinked without losing access. */
  hasPassword: boolean;
  billing: BillingDto;
  storage: StorageDto;
}

/** Photo storage across all the account's albums. */
export interface StorageDto {
  usedBytes: number;
  limitBytes: number;
  /** Extra 100 GB blocks on the Pro subscription. */
  extraBlocks: number;
}

/** Pro subscription state for Settings. `enabled` is false until Polar is configured on the API. */
export interface BillingDto {
  enabled: boolean;
  /** Has subscribed through Polar, so the customer portal (invoices, card, billing details) is available. */
  hasAccount: boolean;
  /** Polar subscription status (active, past_due, canceled, …), or null if never subscribed. */
  status: string | null;
  /** ISO date the current period ends: the renewal date, or when Pro stops if cancelling. */
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** Extra storage can be bought in the app (Polar has the storage add-on product). */
  storageAddon: boolean;
}

export interface PresignedUpload {
  photoId: string;
  url: string;
  headers: Record<string, string>;
}
