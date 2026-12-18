import { prisma } from "@spottie/db";
import { auth } from "../auth";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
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
