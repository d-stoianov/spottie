import { z } from "zod";

const bool = z
  .string()
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3300),
  DATABASE_URL: z.string().min(1),
  // The web app (app.spottie.co): CORS, auth redirects, guest links, bucket CORS.
  APP_URL: z.string().url(),
  // The marketing site (spottie.co); allowed as a CORS / auth origin too.
  LANDING_URL: z.string().url().optional(),
  // Share the session cookie across subdomains (e.g. "spottie.co" covers app. and api.). Unset in dev.
  COOKIE_DOMAIN: z.string().optional(),
  BETTER_AUTH_URL: z.string().url().optional(),
  BETTER_AUTH_SECRET: z.string().min(16),
  GOOGLE_CLIENT_ID: z.string().optional(),
  // Transactional email through Resend (resend.com). Unset in dev: emails are printed to the console.
  RESEND_API_KEY: z.string().optional(),
  // We send from noreply@; replies and every "contact us" go to support@.
  EMAIL_FROM: z.string().default("spottie <noreply@spottie.co>"),
  EMAIL_REPLY_TO: z.string().default("spottie support <support@spottie.co>"),
  // Billing through Polar (polar.sh, merchant of record). Without the token and Pro product, upgrading falls back to contacting us.
  POLAR_ACCESS_TOKEN: z.string().optional(),
  // "sandbox" for sandbox.polar.sh (its own org, token and products); production otherwise.
  POLAR_SERVER: z.enum(["production", "sandbox"]).default("production"),
  POLAR_WEBHOOK_SECRET: z.string().optional(),
  // Product ids: Pro (EUR 24.99/month) and extra storage (EUR 4.99/month per unit; 1 unit = 100 GB).
  POLAR_PRODUCT_PRO: z.string().optional(),
  POLAR_PRODUCT_STORAGE: z.string().optional(),
  // PostHog project key (the same one as VITE_POSTHOG_KEY) for server-side funnel events: sign-ups and payments.
  POSTHOG_KEY: z.string().optional(),
  POSTHOG_HOST: z.string().default("https://eu.i.posthog.com"),
  // Telegram bot that DMs the owner about demos, sign-ups, albums and payments (lib/notify.ts). Off unless both are set.
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Browser API key for the Google Picker (Drive imports). Restrict it to the Picker API and our origins.
  GOOGLE_PICKER_API_KEY: z.string().optional(),
  // Dropbox Chooser (drop-in picker) app key; public, sent to the browser. Allow our origins in the Dropbox app.
  DROPBOX_APP_KEY: z.string().optional(),

  // Storage: "local" (dev; files in LOCAL_STORAGE_DIR) or "s3" (production bucket). Default: s3 if S3_ENDPOINT is set.
  STORAGE_DRIVER: z.enum(["local", "s3"]).optional(),
  // Folder for the local driver, relative to the repo root (gitignored).
  LOCAL_STORAGE_DIR: z.string().default(".storage"),
  // Origin for local file links (/api/storage/…); default APP_URL, whose /api proxies to this API.
  STORAGE_PUBLIC_URL: z.string().url().optional(),

  S3_ENDPOINT: z.string().url().optional(),
  // Endpoint browsers use for presigned URLs, when it differs from S3_ENDPOINT
  // (docker-compose: the API talks to "minio:9000", browsers to localhost:7105).
  S3_PUBLIC_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().default(""),
  S3_SECRET_ACCESS_KEY: z.string().default(""),
  S3_FORCE_PATH_STYLE: bool,
  // Set the bucket's CORS rule (allow APP_URL to PUT) on startup.
  S3_CONFIGURE_CORS: bool,

  FACE_WORKER_URL: z.string().url(),
  WORKER_TOKEN: z.string().min(8),

  // Run the import job loop in this process (default on).
  RUN_JOBS: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment:", z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
/** Browser origins allowed to call the API with credentials. */
export const allowedOrigins = [env.APP_URL, env.LANDING_URL].filter((u): u is string => !!u).map((u) => new URL(u).origin);
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
