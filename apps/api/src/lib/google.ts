import { prisma } from "@spottie/db";
import { auth } from "../auth";
import { AppError } from "./errors";

// drive.file: only the files and folders the user picks in Google's Picker (non-restricted scope,
// no yearly security assessment). Whole-Drive read access (drive.readonly) is deliberately not used.
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const PHOTOS_PICKER_SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";

export async function googleAccount(userId: string) {
  return prisma.account.findFirst({ where: { userId, providerId: "google" } });
}

export async function hasGoogleScope(userId: string, scope: string) {
  return Boolean((await googleAccount(userId))?.scope?.includes(scope));
}

/** A valid Google access token for the user; Better Auth refreshes it when expired. */
export async function googleToken(userId: string) {
  const account = await googleAccount(userId);
  if (!account) throw new Error("Google is not connected");
  const res = await auth.api.getAccessToken({ body: { accountId: account.id, userId } });
  if (!res?.accessToken) throw new Error("Google is not connected");
  return res.accessToken;
}

/**
 * Turn a failed Google API response into an AppError the app translates (errors.GOOGLE_*),
 * and log Google's full answer for us. Typical causes: the API isn't enabled in the Google
 * Cloud project (SERVICE_DISABLED), the grant expired or lacks the scope, or no access.
 */
export async function googleApiError(service: "Google Photos" | "Google Drive", res: Response): Promise<AppError> {
  const text = await res.text().catch(() => "");
  let reason = "";
  try {
    const j = JSON.parse(text) as { error?: { status?: string; details?: { reason?: string }[]; errors?: { reason?: string }[] } };
    reason = j.error?.details?.find((d) => d.reason)?.reason ?? j.error?.errors?.find((e) => e.reason)?.reason ?? j.error?.status ?? "";
  } catch {
    // not JSON
  }
  console.error(`[google] ${service} ${res.status} ${reason}: ${text.slice(0, 600)}`);
  if (["SERVICE_DISABLED", "accessNotConfigured", "API_KEY_SERVICE_BLOCKED"].includes(reason)) {
    return new AppError(503, "GOOGLE_API_DISABLED", `${service} imports aren't available right now. Please try again later or contact support@spottie.co.`, { service });
  }
  if (res.status === 401 || reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT" || reason === "insufficientPermissions") {
    return new AppError(401, "GOOGLE_RECONNECT", `Reconnect ${service} in Settings, then try again.`, { service });
  }
  if (res.status === 404 || reason === "notFound") {
    return new AppError(404, "GOOGLE_NOT_FOUND", `${service} couldn't find that, or you don't have access to it.`, { service });
  }
  return new AppError(502, "GOOGLE_FAILED", `${service} returned an error. Please try again.`, { service });
}

