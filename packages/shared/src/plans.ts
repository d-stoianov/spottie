// Plan limits. Anonymous demo users get a taste; signing up raises the caps;
// PRO (a Stripe subscription, or set manually) removes them.
export type PlanTier = "DEMO" | "FREE" | "PRO";

export interface PlanLimits {
  albums: number;
  photosPerAlbum: number;
  imports: boolean;
  /** Largest single photo, in MB (uploads and every import). */
  maxPhotoMb: number;
  /** Photo storage included, in GB; Pro can add EXTRA_STORAGE blocks on top. */
  storageGb: number;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  DEMO: { albums: 1, photosPerAlbum: 50, imports: false, maxPhotoMb: 10, storageGb: 0.5 },
  FREE: { albums: 3, photosPerAlbum: 100, imports: true, maxPhotoMb: 10, storageGb: 1 },
  PRO: { albums: 50, photosPerAlbum: 2_500, imports: true, maxPhotoMb: 20, storageGb: 100 },
};

/**
 * What we charge (docs/PRODUCT.md). Free has the limits above; Pro is full access
 * for EUR 29.99/month with 100 GB of photo storage; extra storage is EUR 4.99/month per 100 GB.
 * Pro is billed through Stripe (apps/api/src/routes/billing.ts). Storage is advertised only: it is not
 * metered or enforced yet, and the extra-storage add-on is not sold yet.
 */
export const PLAN_PRICING = {
  FREE: { eurPerMonth: 0 },
  PRO: { eurPerMonth: 29.99, storageGb: 100 },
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
export const MAX_ZIP_BYTES = 5 * 1024 * 1024 * 1024;
