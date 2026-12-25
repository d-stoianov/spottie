# Deploying spottie to Railway

One Railway project, three public sites on one domain:

| Host | Service | Code | Image |
| --- | --- | --- | --- |
| `spottie.co` | **landing** | `apps/landing` | `apps/landing/Dockerfile`: Vite build served by Caddy |
| `app.spottie.co` | **webapp** | `apps/webapp` | `apps/webapp/Dockerfile`: Vite build served by Caddy |
| `api.spottie.co` | **api** | `apps/api` | `apps/api/Dockerfile`; pre-deploy runs `prisma migrate deploy`; health `/api/health` |
| (private) | **face** | `workers/face` | `workers/face/Dockerfile`; model baked in; health `/health` |

Plus **Postgres** (Railway's image ships pgvector 0.8; the first migration runs `CREATE EXTENSION vector`) and **photos**, a private Railway Bucket in `ams` (images go out as presigned URLs).

All services build from the **repo root** (leave Root Directory empty) and deploy on every push to `main`. Their settings (Dockerfile path, watch paths, health check, pre-deploy migration, restart policy, domains) live in `.railway/railway.ts`, Railway's infrastructure as code. Variables are not in it (unmanaged): set them with `railway variables`. After editing the file: `railway config plan` to preview, `railway config apply` to push it.

How the pieces talk:
- The webapp calls `https://api.spottie.co/api/...` with credentials. The API allows `APP_URL` and `LANDING_URL` origins (CORS) and Better Auth trusts them.
- The session cookie is set for `.spottie.co` (`COOKIE_DOMAIN`), so app. and api. share it. This only works on a shared custom domain: `*.up.railway.app` hosts are separate sites to the browser, so sign-in fails there.
- The landing site makes no API calls; "Try it free" opens `app.spottie.co/demo`, which starts the demo session and creates the sample album.
- `VITE_API_URL`, `VITE_LANDING_URL` (webapp), `VITE_APP_URL` (landing) and `VITE_POSTHOG_KEY` (both) are build-time variables: change them, then redeploy that service.

## First deploy

```bash
railway login
railway init                                                  # or: railway link <project-id>
ROOT_DOMAIN=spottie.co scripts/railway-setup.sh d-stoianov/spottie
```

`railway-setup.sh` creates Postgres, the `photos` bucket and the four services; wires variables through reference variables (`${{Postgres.DATABASE_URL}}`, `${{photos.ENDPOINT}}`, `${{face.RAILWAY_PRIVATE_DOMAIN}}`, …); generates `WORKER_TOKEN` and `BETTER_AUTH_SECRET`; adds the three custom domains and sets the URL variables; and applies `.railway/railway.ts`.

### DNS
Railway prints a record per custom domain. At your DNS provider create:
- `app` and `api`: **CNAME** to the target Railway shows.
- the apex `spottie.co`: Railway's target as **ALIAS/ANAME** or CNAME flattening (Cloudflare does this automatically), since a plain CNAME isn't allowed at the apex.
- the `_railway-verify` **TXT** records if Railway asks for them.
Certificates are issued once DNS resolves. `railway domain --service <svc> --json` shows the records again.

The API talks to the worker over the private network (`http://face.railway.internal:8800`). The worker binds a dual-stack socket for this.

### SEO
The landing build prerenders one page per language (`apps/landing/scripts/prerender.mjs`): canonical + hreflang, Open Graph/Twitter cards (`/og-image.png`), JSON-LD, plus `sitemap.xml` and `robots.txt`. The app (`noindex`, `robots.txt` disallow) and the API stay out of search. After a deploy, add `https://spottie.co` to Google Search Console and submit `https://spottie.co/sitemap.xml`.

### Demo photos
After the first deploy, upload the demo sample photos once (otherwise "Try it free" albums start empty): `railway run --service api pnpm --filter @spottie/api samples:upload`.

### Storage driver
Production sets `STORAGE_DRIVER=s3` on `api` and `face` (the default whenever `S3_ENDPOINT` is set). Local development uses `STORAGE_DRIVER=local`: files under `.storage/`, same key layout.

### Bucket CORS
Browsers upload straight to the bucket. With `S3_CONFIGURE_CORS=true` (set by the script), the API applies a CORS rule for `APP_URL` on boot. Alternatives: bucket → Settings → **Browser access (CORS)**, or `pnpm --filter @spottie/api storage:cors` with production variables (`railway run …`).

### Google sign-in, Drive and Photos import (optional)
1. Google Cloud console → OAuth client (Web). Authorized JavaScript origins: `https://app.spottie.co`, `http://localhost:7101`. Redirect URIs: `https://api.spottie.co/api/auth/callback/google`, `http://localhost:7101/api/auth/callback/google`.
2. APIs & Services → Library: enable the **Google Drive API**, the **Google Picker API** and the **Google Photos Picker API** (in the same project as the OAuth client; otherwise imports fail with "isn't available right now").
3. Credentials → Create credentials → **API key** for the Drive Picker: restrict it to the *Google Picker API* and to HTTP referrers `https://app.spottie.co/*` and `http://localhost:7101/*`; set it as `GOOGLE_PICKER_API_KEY` on `api`.
Scopes: `drive.file` (only the folders/photos a user picks in Google's Picker; non-restricted, so no yearly security assessment) and `photospicker.mediaitems.readonly`, requested only when a user connects that source. Whole-Drive `drive.readonly` is deliberately not used.
Dropbox imports use Dropbox's own **Chooser** (people pick a folder or photos in a Dropbox window): set `DROPBOX_APP_KEY` (see "Dropbox Chooser" below). Pasting a public shared link still works without a key.
iCloud has no public web API: the "iPhone & iCloud" tab opens the system photo picker (on iPhone/iPad that is the whole iCloud Photos library) and uploads like any upload; iCloud shared-album links remain as a fallback.

### Dropbox Chooser
1. https://www.dropbox.com/developers/apps → **Create app** → *Scoped access*, *Full Dropbox* (the Chooser needs no scopes or OAuth; spottie never gets an access token).
2. In the app's settings, under **Chooser / Saver / Embedder domains**, add `app.spottie.co` and `localhost`.
3. Copy the **App key** (not the secret) into `DROPBOX_APP_KEY` on `api`. The key is public: the browser loads Dropbox's script with it.
4. Put `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_PICKER_API_KEY` in `.env.prod` (see `.env.prod.example`) → `scripts/railway-env-push.sh` → redeploy `api`.

## Variables reference

| Variable | api | face | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | ✓ | ✓ | `${{Postgres.DATABASE_URL}}` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | ✓ | ✓ | from `railway bucket credentials` (references to the bucket do not resolve) |
| `S3_FORCE_PATH_STYLE` | ✓ | ✓ | `false` on Railway, `true` for MinIO |
| `WORKER_TOKEN` | ✓ | ✓ | shared secret for `/embed` |
| `FACE_WORKER_URL` | ✓ | | `http://${{face.RAILWAY_PRIVATE_DOMAIN}}:8800` |
| `APP_URL` | ✓ | | the web app, `https://app.spottie.co` (CORS, auth redirects, bucket CORS) |
| `BETTER_AUTH_URL` | ✓ | | the API itself, `https://api.spottie.co` |
| `LANDING_URL` | ✓ | | `https://spottie.co` (allowed origin) |
| `COOKIE_DOMAIN` | ✓ | | `spottie.co`: one session cookie for app. and api. |
| `BETTER_AUTH_SECRET` | ✓ | | auth secret |
| `S3_CONFIGURE_CORS` | ✓ | | apply bucket CORS on boot |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | ✓ | | optional |
| `RESEND_API_KEY` | ✓ | | Resend API key: sign-up codes and the welcome email. Without it nothing is sent (codes are logged) |
| `POLAR_ACCESS_TOKEN`, `POLAR_PRODUCT_PRO`, `POLAR_WEBHOOK_SECRET` | ✓ | | Pro billing (see Billing below). Without them, Upgrade buttons email us instead |
| `POLAR_PRODUCT_STORAGE` | ✓ | | optional; the extra-storage product. Without it, Pro users email us for more space |
| `POLAR_SERVER` | ✓ | | `production` (default) or `sandbox` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | ✓ | | optional; a bot DMs the owner about demos, sign-ups, albums and payments. Token from @BotFather; the chat id is your user id, and you must press Start on the bot once |
| `EMAIL_FROM`, `EMAIL_REPLY_TO` | ✓ | | optional; every email is sent from `spottie <noreply@spottie.co>` with replies to `support@spottie.co` (the address customers contact) |
| `PORT` | 3300 | 8800 | |
| `WORKER_CONCURRENCY` | | ✓ | job threads per worker (default 1) |
| `NSFW_FILTER`, `NSFW_THRESHOLD`, `NSFW_LABELS` | | ✓ | content filter (on, 0.65, explicit NudeNet labels) |

Build variables: **webapp** `VITE_API_URL=https://api.spottie.co`, `VITE_LANDING_URL=https://spottie.co`; **landing** `VITE_APP_URL=https://app.spottie.co`. Both: `VITE_POSTHOG_KEY` (PostHog project token, EU cloud; analytics and session recordings run only in builds that have it, so set it on Railway only; `VITE_POSTHOG_HOST` overrides `https://eu.i.posthog.com`). Caddy listens on `PORT` (Railway sets it).

**Funnel (PostHog):** landing pageviews (`app = landing`) → `demo_started` (webapp) → `signed_up` with `method` email or google (API) → `subscription_started` / `subscription_canceled` (API, from the Polar webhook). The API also sends `logged_in` and `album_created` for real accounts. The webapp identifies signed-in users by account id, and the API sends its events with that id, so they join one person. Set **api** `POSTHOG_KEY` to the same project token as `VITE_POSTHOG_KEY` (runtime variable; `POSTHOG_HOST` defaults to the EU cloud); without it the API sends nothing.

## Scaling
- Face throughput: raise the `face` service's CPU, `WORKER_CONCURRENCY`, or replicas. Jobs are claimed with `FOR UPDATE SKIP LOCKED`, so replicas never double-process.
- The API runs the import job loop in-process. For several API replicas this is still safe (same locking), or set `RUN_JOBS=false` on all but one.

## Operations
- Logs: `railway logs --service api` / `--service face`
- DB shell: `railway connect Postgres`
- Failed jobs: `select queue, last_error, count(*) from jobs where status='FAILED' group by 1,2;`

## Email (Resend)

Sign-up with email and password asks for a 6-digit code (valid 10 minutes) before the first session; the welcome email follows once it's confirmed (Google sign-ups get it right away). Templates: `apps/api/src/emails/`, sender: `apps/api/src/lib/mail.ts`.

1. Resend → Domains → `spottie.co` (region eu-west-1). Add its DNS records at the registrar (Namecheap): the DKIM `TXT` at `resend._domainkey`, and the `CNAME`s at `send` and `rsend`. Copy the values from the Resend dashboard, then click **Verify**. Until the domain is verified, Resend rejects every send (the API logs the error and sign-ups can't receive their code).
2. Recommended: a DMARC record, `TXT` at `_dmarc`: `v=DMARC1; p=none;`.
3. Set `RESEND_API_KEY` on `api` and redeploy.

## Billing (Polar)

Polar (polar.sh) is our merchant of record: it sells to the customer, charges and files VAT / sales tax, issues invoices and pays us out. Pro is a Polar subscription. Upgrade opens Polar Checkout (card, Apple/Google Pay, billing address, optional VAT ID, discount codes); the webhook sets `user.plan` (active, trialing and past_due keep Pro; anything else is Free); Settings → Billing shows the renewal date and opens Polar's customer portal for card, invoices, billing details and cancelling. Customers are keyed by our user id (Polar's external customer id). Code: `apps/api/src/routes/billing.ts`. The landing page's Pro button opens `app.spottie.co/settings?upgrade=pro`, which goes straight to Checkout (after sign-in if needed).

Extra storage is a second subscription on the storage product (unit-based, 1 unit = 100 GB). The first block goes through Checkout; after that the storage meter changes its units (prorated), and removing the last block revokes it. It follows Pro: it stops renewing when Pro is cancelled and is revoked when Pro ends.

1. Polar dashboard (org `spottie`) → Products: **spottie Pro** (EUR 24.99 / month) and **spottie extra storage** (EUR 4.99 / month per unit). Their ids go in `POLAR_PRODUCT_PRO` and `POLAR_PRODUCT_STORAGE`.
2. Settings → Developers → **New token** (organization access token) into `POLAR_ACCESS_TOKEN`.
3. Settings → Webhooks → **Add endpoint** `https://api.spottie.co/api/billing/webhook`, format **Raw**, events `subscription.*` (created, updated, active, canceled, uncanceled, revoked, past_due). Copy its secret into `POLAR_WEBHOOK_SECRET`.
4. Settings → Subscriptions: turn on **Allow multiple subscriptions** (Pro and extra storage are two subscriptions).
5. Finance → Account: identity check and payout account, so Polar can pay out.
6. Locally: use the sandbox (`POLAR_SERVER=sandbox`, a sandbox token and sandbox products) and `polar webhook listen http://localhost:7102/api/billing/webhook` for events; pay with card `4242 4242 4242 4242`.

Storage: Demo 0.5 GB, Free 1 GB, Pro 100 GB plus blocks (`packages/shared/src/plans.ts`). Usage is the sum of photo sizes across the account's albums; uploads and imports stop with STORAGE_FULL when it's used up.

Pro users set by hand (no Polar subscription) keep Pro; the webhook only touches users with a Polar subscription.

