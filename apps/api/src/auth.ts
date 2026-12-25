import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { anonymous, emailOTP } from "better-auth/plugins";
import { prisma } from "@spottie/db";
import { allowedOrigins, env, googleEnabled } from "./env";
import { verifyCodeEmail, welcomeEmail } from "./emails/templates";
import { mailUrls, sendEmailInBackground } from "./lib/mail";
import { track } from "./lib/analytics";
import { notifyOwner } from "./lib/notify";
import { fetchGooglePicture } from "./lib/avatar";

/** Code lifetime, also shown in the email. */
const CODE_MINUTES = 10;
const firstName = (name?: string | null) => name?.trim().split(/\s+/)[0] || undefined;
const sendWelcome = (user: { email: string; name?: string | null }) =>
  sendEmailInBackground(user.email, welcomeEmail({ ...mailUrls, name: firstName(user.name) }), "welcome email");

export { DRIVE_SCOPE } from "./lib/google";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL ?? env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  // The app and the landing site live on their own subdomains (app.spottie.co, spottie.co);
  // the API is api.spottie.co. Callback URLs point at the app, so its origin must be trusted.
  trustedOrigins: allowedOrigins,
  advanced: env.COOKIE_DOMAIN ? { crossSubDomainCookies: { enabled: true, domain: env.COOKIE_DOMAIN } } : {},
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  // 30 days, extended at most once a day while in use. Demo (anonymous) accounts are deleted by the
  // API's sweep DEMO_LIFETIME_DAYS after they were made (lib/demos.ts), sessions and all.
  session: { expiresIn: 30 * 24 * 3600, updateAge: 24 * 3600 },
  // Email + password accounts confirm their address with a 6-digit code (emailOTP below) before the first session.
  // Signing in unconfirmed sends a fresh code; the webapp then shows the code step.
  emailAndPassword: { enabled: true, minPasswordLength: 8, requireEmailVerification: true },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    afterEmailVerification: async (user) => {
      sendWelcome(user);
      // Email sign-ups count once the address is confirmed (an unconfirmed account can't be used).
      track(user.id, "signed_up", { method: "email" });
      notifyOwner("🎉 New account (email)", user.id);
    },
  },
  databaseHooks: {
    account: {
      create: {
        // Linking Google to an email account: take the Google profile picture if the user has no photo yet.
        after: async (account) => {
          if (account.providerId !== "google" || !account.accessToken) return;
          // A Google sign-up (not linking Google to an existing email account): its first and only account.
          const accounts = await prisma.account.count({ where: { userId: account.userId } });
          if (accounts === 1) {
            track(account.userId, "signed_up", { method: "google" });
            notifyOwner("🎉 New account (Google)", account.userId);
          }
          const user = await prisma.user.findUnique({ where: { id: account.userId }, select: { image: true, avatarKey: true } });
          if (!user || user.image || user.avatarKey) return;
          const picture = await fetchGooglePicture(account.accessToken).catch(() => null);
          if (picture) await prisma.user.update({ where: { id: account.userId }, data: { image: picture } });
        },
      },
    },
    user: {
      create: {
        // Google sign-ups arrive verified and never pass the code step: welcome them here.
        after: async (user) => {
          const u = user as typeof user & { isAnonymous?: boolean | null };
          if (u.emailVerified && !u.isAnonymous) sendWelcome(u);
          if (u.isAnonymous) notifyOwner("👀 Demo started");
        },
      },
    },
    session: {
      create: {
        // Every new session of a real account, the first one after sign-up included. PostHog only: too frequent for a DM.
        after: async (session) => {
          const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { isAnonymous: true } });
          if (user && !user.isAnonymous) track(session.userId, "logged_in");
        },
      },
    },
  },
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
    emailOTP({
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      expiresIn: CODE_MINUTES * 60,
      allowedAttempts: 5,
      async sendVerificationOTP({ email, otp }) {
        // Not awaited (timing attacks; a slow provider must not block sign-up).
        void prisma.user
          .findUnique({ where: { email }, select: { name: true } })
          .then((u) => sendEmailInBackground(email, verifyCodeEmail({ ...mailUrls, code: otp, name: firstName(u?.name), minutes: CODE_MINUTES }), "verification code"));
      },
    }),
    // Demo mode: try spottie without an account; signing up keeps the albums.
    anonymous({
      emailDomainName: "demo.spottie.local",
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
