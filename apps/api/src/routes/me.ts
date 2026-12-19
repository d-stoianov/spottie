import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { prisma } from "@spottie/db";
import { planTier, PLAN_LIMITS, type MeDto } from "@spottie/shared";
import { DRIVE_SCOPE, PHOTOS_PICKER_SCOPE } from "../lib/google";
import { googleEnabled } from "../env";
import { billingEnabled } from "./billing";
import { requireUser, type AppEnv } from "./context";
import { auth } from "../auth";
import { AVATAR_TYPES, MAX_AVATAR_BYTES, avatarUrl, fetchGooglePicture, saveUploadedAvatar } from "../lib/avatar";
import { deleteKeys } from "../lib/storage";

export const me = new Hono<AppEnv>().get("/", async (c) => {
  const user = requireUser(c);
  const [dbUser, google, password] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    prisma.account.findFirst({ where: { userId: user.id, providerId: "google" } }),
    prisma.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } }),
  ]);
  const tier = planTier(dbUser);
  const body: MeDto = {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.isAnonymous ? "" : dbUser.email,
    isAnonymous: dbUser.isAnonymous,
    avatarUrl: await avatarUrl(dbUser),
    canUseGooglePhoto: Boolean(google),
    tier,
    limits: PLAN_LIMITS[tier],
    googleDriveConnected: Boolean(google?.scope?.includes(DRIVE_SCOPE)),
    googlePhotosConnected: Boolean(google?.scope?.includes(PHOTOS_PICKER_SCOPE)),
    googleEnabled,
    googleLinked: Boolean(google),
    googleAccountId: google?.id ?? null,
    hasPassword: Boolean(password),
    billing: {
      enabled: billingEnabled,
      hasAccount: Boolean(dbUser.stripeCustomerId),
      status: dbUser.subscriptionStatus,
      periodEnd: dbUser.currentPeriodEnd?.toISOString() ?? null,
      cancelAtPeriodEnd: dbUser.cancelAtPeriodEnd,
    },
  };
  return c.json(body);
})
  /** Upload a profile photo (multipart field "file"); it replaces the Google picture. */
  .post("/avatar", async (c) => {
    const user = requireUser(c);
    if (user.isAnonymous) throw new HTTPException(403, { message: "Create an account to add a photo" });
    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) throw new HTTPException(400, { message: "No file" });
    if (!AVATAR_TYPES.includes(file.type)) throw new HTTPException(400, { message: "Use a JPEG, PNG, WebP or HEIC image" });
    if (file.size > MAX_AVATAR_BYTES) throw new HTTPException(400, { message: "The photo must be under 8 MB" });
    const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarKey: true } });
    try {
      await saveUploadedAvatar(user.id, Buffer.from(await file.arrayBuffer()), current.avatarKey);
    } catch {
      throw new HTTPException(400, { message: "That image couldn't be read" });
    }
    return c.json({ ok: true });
  })
  /** Use the current Google profile picture (fetched with the linked Google account). */
  .post("/avatar/google", async (c) => {
    const user = requireUser(c);
    let picture: string | null = null;
    try {
      const account = await prisma.account.findFirst({ where: { userId: user.id, providerId: "google" }, select: { id: true } });
      if (!account) throw new Error("not linked");
      // Refreshes the Google token if it expired.
      const token = await auth.api.getAccessToken({ body: { accountId: account.id, userId: user.id }, headers: c.req.raw.headers });
      if (token?.accessToken) picture = await fetchGooglePicture(token.accessToken);
    } catch {
      throw new HTTPException(409, { message: "Link Google first, then try again" });
    }
    if (!picture) throw new HTTPException(404, { message: "Your Google account has no profile photo" });
    const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarKey: true } });
    await prisma.user.update({ where: { id: user.id }, data: { image: picture, avatarKey: null } });
    if (current.avatarKey) await deleteKeys([current.avatarKey]).catch(() => {});
    return c.json({ ok: true });
  })
  /** Remove the photo (uploaded and Google): back to initials. */
  .delete("/avatar", async (c) => {
    const user = requireUser(c);
    const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarKey: true } });
    await prisma.user.update({ where: { id: user.id }, data: { image: null, avatarKey: null } });
    if (current.avatarKey) await deleteKeys([current.avatarKey]).catch(() => {});
    return c.json({ ok: true });
  });
