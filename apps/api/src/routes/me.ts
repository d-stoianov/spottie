import { Hono } from "hono";
import { prisma } from "@spottie/db";
import { planTier, PLAN_LIMITS, type MeDto } from "@spottie/shared";
import { DRIVE_SCOPE, PHOTOS_PICKER_SCOPE } from "../lib/google";
import { googleEnabled } from "../env";
import { billingEnabled } from "./billing";
import { requireUser, type AppEnv } from "./context";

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
});
