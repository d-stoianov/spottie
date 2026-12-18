import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { anonymous } from "better-auth/plugins";
import { prisma } from "@spotme/db";
import { env, googleEnabled } from "./env";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL ?? env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [new URL(env.APP_URL).origin],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
          // Offline access so Drive imports keep working in the background.
          accessType: "offline",
          prompt: "select_account consent",
        },
      }
    : {},
  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"], allowDifferentEmails: true },
  },
  user: {
    additionalFields: {
      plan: { type: "string", input: false, defaultValue: "FREE" },
    },
  },
  plugins: [
    // Demo mode: try SpotMe without an account; signing up keeps the albums.
    anonymous({
      emailDomainName: "demo.spotme.local",
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        const from = anonymousUser.user.id;
        const to = newUser.user.id;
        await prisma.$transaction([
          prisma.album.updateMany({ where: { ownerId: from }, data: { ownerId: to } }),
          prisma.import.updateMany({ where: { userId: from }, data: { userId: to } }),
        ]);
      },
    }),
  ],
});

export type SessionUser = typeof auth.$Infer.Session.user;
