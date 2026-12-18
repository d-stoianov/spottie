// Plan limits. Anonymous demo users get a taste; signing up raises the caps;
// PRO (paid, set manually until billing lands) removes them.
export type PlanTier = "DEMO" | "FREE" | "PRO";

export interface PlanLimits {
  albums: number;
  photosPerAlbum: number;
  imports: boolean;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  DEMO: { albums: 1, photosPerAlbum: 50, imports: false },
  FREE: { albums: 3, photosPerAlbum: 500, imports: true },
  PRO: { albums: 1000, photosPerAlbum: 20_000, imports: true },
};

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

export const MAX_PHOTO_BYTES = 40 * 1024 * 1024;
export const MAX_ZIP_BYTES = 5 * 1024 * 1024 * 1024;
