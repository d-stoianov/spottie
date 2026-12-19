// Plan limits. Anonymous demo users get a taste; signing up raises the caps;
// PRO (a Polar subscription, or set manually) removes them.
export type PlanTier = "DEMO" | "FREE" | "PRO";

export interface PlanLimits {
  albums: number;
  photosPerAlbum: number;
  imports: boolean;
  /** Largest single photo, in MB (uploads and every import). */
  maxPhotoMb: number;
  /** Photo storage included, in GB; Pro can add EXTRA_STORAGE blocks on top. */
  storageGb: number;
  /** Largest zip archive that can be imported, in GB. */
  zipImportGb: number;
  /** Guests' "download all": the photos come as zips of at most this many GB each (part 1, part 2, …). */
  zipDownloadGb: number;
}

/** "No limit" for counts (albums, photos per album). A number, not Infinity, so it survives JSON. */
export const UNLIMITED = 1_000_000;
export const isUnlimited = (n: number) => n >= UNLIMITED;

/** The demo album starts with this many sample photos (apps/api/seed/first-event); they count against its photo cap. */
export const DEMO_SAMPLE_PHOTOS = 18;

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  // The demo costs us storage and face scanning for people who may never sign up: 20 photos of your own
  // next to the samples, 100 MB, and the account is deleted 3 days after it's made (apps/api/src/lib/demos.ts).
  DEMO: { albums: 1, photosPerAlbum: DEMO_SAMPLE_PHOTOS + 20, imports: false, maxPhotoMb: 5, storageGb: 0.1, zipImportGb: 0, zipDownloadGb: 0.25 },
  FREE: { albums: 3, photosPerAlbum: 100, imports: true, maxPhotoMb: 10, storageGb: 0.5, zipImportGb: 1, zipDownloadGb: 0.5 },
  PRO: { albums: UNLIMITED, photosPerAlbum: UNLIMITED, imports: true, maxPhotoMb: 20, storageGb: 100, zipImportGb: 20, zipDownloadGb: 10 },
};

/** How long an anonymous demo account lives, in days, before it and its album are deleted. */
export const DEMO_LIFETIME_DAYS = 3;

/**
 * What we charge (docs/PRODUCT.md). Free has the limits above; Pro is full access
 * for EUR 24.99/month with 100 GB of photo storage; extra storage is EUR 4.99/month per 100 GB.
 * Pro and extra storage are billed through Polar, our merchant of record (apps/api/src/routes/billing.ts).
 */
export const PLAN_PRICING = {
  FREE: { eurPerMonth: 0 },
  PRO: { eurPerMonth: 24.99, storageGb: 100 },
  /** Add-on for Pro, bought in blocks. */
  EXTRA_STORAGE: { eurPerMonth: 4.99, storageGb: 100 },
} as const;

export function planTier(user: { isAnonymous?: boolean | null; plan?: string | null }): PlanTier {
  if (user.isAnonymous) return "DEMO";
  return user.plan === "PRO" ? "PRO" : "FREE";
}

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

/** File extensions of the photo formats above (pickers that filter by extension, e.g. Dropbox). */
export const PHOTO_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"] as const;

/** `accept` for file inputs: only the photo formats we import (no PDFs, GIFs, videos, …). */
export const PHOTO_FILE_ACCEPT = [...ACCEPTED_IMAGE_TYPES, ...PHOTO_EXTENSIONS].join(",");

/** Album cover/banner uploads: browser-renderable formats only. */
export const COVER_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_COVER_BYTES = 15 * 1024 * 1024;

/** The largest photo any plan accepts (Pro); each plan's own cap is PLAN_LIMITS[tier].maxPhotoMb. */
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
export const photoBytesLimit = (limits: PlanLimits) => limits.maxPhotoMb * 1024 * 1024;

const GB = 1024 ** 3;
/** Total photo storage: the plan's own plus any extra 100 GB blocks (Pro only). */
export const storageBytesLimit = (limits: PlanLimits, extraBlocks = 0) => Math.round((limits.storageGb + extraBlocks * PLAN_PRICING.EXTRA_STORAGE.storageGb) * GB);
/** The largest zip any plan may import (Pro); each plan's own cap is PLAN_LIMITS[tier].zipImportGb. */
export const MAX_ZIP_BYTES = PLAN_LIMITS.PRO.zipImportGb * GB;
export const zipImportBytesLimit = (limits: PlanLimits) => Math.round(limits.zipImportGb * GB);
export const zipDownloadBytesLimit = (limits: PlanLimits) => Math.round(limits.zipDownloadGb * GB);
