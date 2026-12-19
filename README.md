<p align="center"><img src="docs/brand/logo/spottie-lockup.png" width="260" alt="spottie"></p>

<p align="center"><b>Stop scrolling. Start spotting.</b><br>2,000 photos. One selfie. All of you.</p>

![spottie: a lens finds one guest in a party crowd](docs/brand/marketing/og-image.png)

**spottie finds you in the event photos.** A photographer uploads the whole party, wedding or conference and shares one link or QR code. Each guest takes one selfie and instantly gets only the photos they're in. No app, no account, and the selfie is never stored.

## The problem

After every event the same thing happens. Someone shares a 1,500-photo folder, and every guest scrolls through all of it squinting for their own face. Most give up by page three, and the photographer gets "can you send me the ones I'm in?" messages for weeks.

## Who it's for

- **Photographers** (weddings, parties, corporate events, sports, festivals): deliver photos in a way guests love, and get credit and repeat bookings.
- **Event organizers and venues**: one QR code on the table card or the screen, and everyone gets their photos.
- **Guests**: open a link, take a selfie, download your photos. Nothing to install, nothing to sign up for.

## How it works

1. **Create an album** for the event.
2. **Bring the photos**: drag in thousands of photos or whole folders, upload a zip, or import from Google Drive, Google Photos, Dropbox, an iCloud Shared Album or a list of image URLs.
3. **spottie scans every face** in the background. Each face becomes a private 512-number face signature. Duplicates are detected, photos without faces are flagged, and explicit photos are filtered out before indexing.
4. **Share one link or QR code** (`/a/<album>`), or print the QR poster.
5. **Guests take a selfie.** It's compared against every face in the album in under a second: "You're in 14 photos", with one-tap download of all of them.

![The landing page hero](docs/brand/screenshots/landing-hero.png)

## What's built

| Area | Details |
|---|---|
| Accounts | Email + password and Google sign-in (Better Auth). "Try it free, no signup" starts an anonymous demo with a pre-filled sample album; signing up keeps it. |
| Plans | Demo (1 album, 20 photos of your own next to the samples, deleted after 3 days), Free (3 albums, 100 photos each, 500 MB, all imports), Pro (€24.99/month, unlimited albums and photos, 100 GB; extra storage €4.99/month per 100 GB), billed through Polar. See `packages/shared/src/plans.ts`. |
| Uploads and imports | Direct-to-bucket uploads with progress; background imports from Drive, Google Photos (Picker), Dropbox, iCloud Shared Albums, zip (up to 5 GB) and URL lists. |
| Faces | Python worker with InsightFace (buffalo_l): EXIF rotation, thumbnails, duplicate detection, quality filter, NudeNet content filter. |
| Matching | Exact cosine search with pgvector within one album, with per-album strictness. |
| Guests | Camera with a face guide or photo upload, results gallery ("Best match" or "In order"), single and zip download, revisitable results. Six languages (en, nl, de, es, uk, ru). |
| Owners | Dashboard, album page with cover banner, QR code and A4 QR poster, a full photo library with filters, multi-select and a viewer. |
| Privacy | Selfies are processed in memory and never stored. Private bucket, short-lived signed URLs, guest links can be switched off. |

Full detail and the roadmap (billing, people clustering, branded galleries, live events): [`docs/PRODUCT.md`](docs/PRODUCT.md).

## Brand

The name is always lowercase: **spottie** (spot + selfie). The mark is "the peek": a navy photo tile on a small stack of coral photos, with a coral face peeking up from the bottom edge, meaning *you're somewhere in the pile, and we spotted you.*

<p>
  <img src="docs/brand/logo/spottie-mark-512.png" width="120" alt="spottie mark">&nbsp;&nbsp;
  <img src="docs/brand/logo/spottie-mark-dark-512.png" width="120" alt="spottie mark for dark backgrounds" style="background:#0d1526;border-radius:16px">
</p>

| | |
|---|---|
| Colors | Navy `#0f1f3d` (ink, logo tile), coral `#ff6f61` (face and every action; `#e04a3c` for coral text), blush `#ffc7c0`, warm canvas `#fbf8f6`, navy gallery `#0d1526` |
| Type | **Baloo 2** (extra-bold) for the wordmark and headings, **Plus Jakarta Sans** for body and UI |
| Voice | Short, warm, a little playful. The enemy is endless scrolling; the hero is *you, found*. "Your face is the search bar." "Every guest. Every photo. Found." |
| Signature visual | The lens: a coral ring over one guest's face, an even (undistorted) zoom, a fish-eye vignette at the rim, and the crowd blurring and darkening around it. Used in the landing hero, the share image and the launch email. |

![The logo in context: light, dark, favicon, dashboard, guest screen and gallery](docs/design/references/03-spottie-logo-in-context.png)

Rules, photography guidelines and slogans: [`docs/BRAND.md`](docs/BRAND.md). UI direction: [`docs/design/DESIGN.md`](docs/design/DESIGN.md). Logo files: [`docs/brand/logo/`](docs/brand/logo/).

### Marketing visuals

Generated by `node docs/brand/marketing/build.mjs` ([details](docs/brand/marketing/README.md)).

<p>
  <img src="docs/brand/marketing/social-post.png" width="380" alt="Square social post: 2,000 photos. One selfie. All of you.">&nbsp;
  <img src="docs/brand/marketing/table-card.png" width="270" alt="Printable event table card with a QR code">
</p>

### Emails

Templates in `apps/api/src/emails/` (confirmation code, welcome, launch). Preview with `pnpm --filter @spottie/api email:preview`. They aren't sent yet: no email provider is wired up. [Details](docs/brand/emails/README.md).

<p>
  <img src="docs/brand/emails/verify-code.png" width="260" alt="Confirmation code email">&nbsp;
  <img src="docs/brand/emails/welcome.png" width="260" alt="Welcome email">&nbsp;
  <img src="docs/brand/emails/launch.png" width="260" alt="Launch email">
</p>

## Architecture

```
apps/landing     spottie.co: marketing site (Vite + React), prerendered per language (/, /nl/, …) with SEO tags, sitemap.xml, robots.txt
apps/webapp      app.spottie.co: the app (React 19 + Vite + Tailwind v4 + TanStack Query), routes at the root
apps/api         api.spottie.co: Hono API (Better Auth, albums, uploads, imports, matching, email templates)
packages/ui      shared brand UI: tokens (styles.css), Mark/Logo/buttons, i18n in six languages, language switcher
packages/db      Prisma 7 schema + migrations (Postgres + pgvector), shared client
packages/shared  zod schemas, DTO types, plan limits and pricing
workers/face     Python worker: NudeNet content filter, InsightFace (buffalo_l) faces + embeddings, /embed for selfies
docker/          image helpers: API migrations/entrypoint, Caddyfile for the static sites
scripts/         Railway setup / deploy / env push
docs/            product, brand, design references, logo, marketing and email assets
```

How data flows: browser → presigned PUT → bucket → `jobs` row (`face.process`) → Python worker detects faces → `faces.embedding vector(512)`. A selfie → API → worker `/embed` → pgvector cosine search within the album → `match_sessions`. Postgres also runs the job queue (`FOR UPDATE SKIP LOCKED`); the queue SQL is duplicated in `apps/api/src/lib/jobs.ts` and `workers/face/src/spottie_face/jobs.py`, so change both together.

## Local development

Requirements: Node 22+, pnpm 10, Docker, [uv](https://docs.astral.sh/uv/) (Python 3.12).

```bash
cp .env.example .env
pnpm install
pnpm infra:up          # Postgres (pgvector) on :7104 (MinIO on :7105 is only for STORAGE_DRIVER=s3)
pnpm db:deploy         # apply migrations
pnpm worker:dev        # face worker on :7103 (first run downloads the ~300 MB model)
pnpm dev               # landing, app and API (below)
```

Local addresses (ports start at 7100):

| | Local | Production |
|---|---|---|
| Landing | http://localhost:7100 | https://spottie.co |
| Web app | http://localhost:7101 | https://app.spottie.co |
| API | http://localhost:7102 (the app also proxies `/api` to it) | https://api.spottie.co |
| Face worker | :7103 | private network |
| Postgres | :7104 | Railway |
| Photo storage | `.storage/` at the repo root (gitignored) | Railway Bucket |

Photos, thumbnails, covers and imports are stored locally in `.storage/` with the same keys as the bucket (`albums/<id>/photos/…`); the app serves them through signed `/api/storage/…` links. Production uses the S3 bucket (`STORAGE_DRIVER=s3`). To run against MinIO locally, set `STORAGE_DRIVER=s3` and use the `S3_*` lines in `.env`.

Plain `localhost` on purpose: Google sign-in only accepts `http` redirect URIs on `localhost`, so the Google OAuth client lists `http://localhost:7101` and `http://localhost:7101/api/auth/callback/google`. `localhost` is also a secure context, so the selfie camera works over http.

The backend in containers (the production images): `docker compose --profile app up --build` (API on :7102, face worker on :7103); run the app and landing with `pnpm dev`.

Schema changes: edit `packages/db/prisma/schema.prisma`, then `pnpm db:migrate`. The worker writes `photos`, `faces` and `jobs` with raw SQL, so keep those column names stable.

## Checks

```bash
pnpm typecheck   # also verifies every locale matches en.json
pnpm build
```

## Deploy

Railway: four services (landing, webapp, api, face), each with its own Dockerfile (settings in `.railway/railway.ts`), a Railway Bucket for photos and Postgres with pgvector. Every push to `main` deploys. [`DEPLOY.md`](DEPLOY.md).
