# spottie: product context

## One line
**spottie finds you in the event photos.** A photographer uploads the whole party, wedding or conference. Each guest takes one selfie and instantly gets only the photos they're in, with no scrolling through 2,000 pictures of other people.

## The problem
After every event the same thing happens. Someone shares a 1,500-photo Google Drive folder, and every guest scrolls through all of it squinting for their own face. Most give up after page three. Photographers get messages like "can you send me the ones I'm in?" for weeks.

## Who it's for
- **Photographers** (weddings, parties, corporate events, sports, festivals): deliver photos in a way guests love, and get credit and repeat bookings.
- **Event organizers and venues**: one QR code on the table card or the screen, and everyone gets their photos.
- **Guests** (no account, no app): open a link, take a selfie, download your photos.

## How it works
1. **Create an album** for the event (name, date).
2. **Bring the photos**: drag in thousands of photos or whole folders, upload a zip, import a Google Drive folder, pick photos from Google Photos, paste a Dropbox shared folder or iCloud Shared Album link, or paste a list of image URLs.
3. **spottie scans every face** in the background. Each face becomes a private numeric face signature (512-d ArcFace embedding). Duplicates are detected and photos without faces are flagged.
4. **Share one link or QR code** (`/a/<album>`).
5. **Guests take a selfie.** It is compared against every face in the album in under a second, and the guest sees "You're in 14 photos" with a one-tap zip download.

## Capabilities (built)
- **Accounts**: email + password and Google sign-in (Better Auth). There is also an **anonymous demo**: "Try it free, no signup" creates a temporary account with one album. Signing up later keeps the album; otherwise the demo is deleted 3 days after it was made (`DEMO_LIFETIME_DAYS`, `apps/api/src/lib/demos.ts`).
- **Plans** (`packages/shared/src/plans.ts`):
  - Demo: 1 album with the 18 sample photos plus up to 20 of your own, 100 MB, photos up to 5 MB, browser uploads only, deleted after 3 days.
  - Free: 3 albums, 100 photos each, **500 MB of photo storage**, all imports (zips up to 1 GB); guests' "download all" comes in zips of up to 500 MB each.
  - Pro: **€24.99/month**, full access: **unlimited albums and photos**, **100 GB of photo storage**, zip imports up to 20 GB, guest zips up to 10 GB each. Extra storage: **€4.99/month per 100 GB**, as many blocks as needed. Billed through Polar, our merchant of record (Checkout, webhook, customer portal; see `DEPLOY.md`), or set manually.
  - Prices live in `PLAN_PRICING` (`packages/shared/src/plans.ts`) and show on the landing page (#pricing), the sidebar upgrade card and Settings.
- **Uploads**: go directly from the browser to storage (presigned URLs), in parallel and in batches, with progress, folder drag-and-drop, and JPEG/PNG/WebP/HEIC up to 40 MB.
- **Imports** run as background jobs with live progress (`apps/api/src/imports/`):
  - Google Drive folder, recursive, using a read-only Drive scope.
  - Google Photos through the official Picker API. The user picks up to 2,000 photos or albums in Google's picker; library-wide access no longer exists for third-party apps.
  - Dropbox shared folder or photo link. Shared folders download as a zip, so no Dropbox API key is needed.
  - iCloud Shared Album link (Public Website on). This uses the endpoints of iCloud's web viewer, which are unofficial and may change. Shared Albums keep photos at up to ~2048px.
  - Zip archive (up to 1 GB on Free, 20 GB on Pro), unpacked on the server.
  - A list of public image URLs, with SSRF protection.
- **Content filter**: every photo is checked for explicit nudity (NudeNet, ONNX) before faces are indexed. A flagged photo becomes `NSFW`: it is never indexed, matched or shown to guests, and the owner sees a blurred thumbnail with "Show original" and delete. Tune it with `NSFW_THRESHOLD` (default 0.65; 0 false positives on our 39-photo safe set) and `NSFW_LABELS`, or turn it off with `NSFW_FILTER=false`.
- **Face processing** (Python worker, InsightFace buffalo_l): EXIF rotation, thumbnails, SHA-256 duplicate detection, and retries on failure. The detector runs at two sizes together (`DET_SIZES`, default 640 and 1280) so small faces in group and wide shots are found, and keeps faces down to 20 px / detector score 0.3. Each face is embedded together with its mirror image and the two are averaged (flip test). After worker changes, rescan existing albums with `pnpm --filter @spottie/api faces:rescan <albumId>… | --all`.
- **Matching** (`apps/api/src/lib/match.ts`): exact cosine search with pgvector over one album. Each album has a configurable strictness threshold. Close-up selfies are handled with a padded retry.
  - Weak faces (under 32 px or detector score under 0.5) lose 0.1 from their score, so they mostly land in "Maybe you?".
  - Query expansion: the best matches (at least 0.08 over the threshold, up to 5) are averaged with the selfie and the album is searched again. These faces carry the event's light and angles, so harder photos of the guest score higher.
  - "Maybe you?" shows photos up to 0.12 below the threshold. Guests answer "That's me" or "Not me". "That's me" makes the photo a match and searches again from that face plus the guest's best matches (the selfie isn't kept). "Not me" hides the photo for good.
- **Guest experience**: no account, a camera or a photo upload (the phone's own camera-or-library picker), a results gallery, single-photo download, and download-all as a zip (split into parts by the album owner's plan: `zipDownloadGb`). Match sessions persist, so the link can be revisited.
  - **Selfie camera** (`SelfieCapture.tsx`): a fixed guide circle; on-device face detection (MediaPipe) gives hints until the face is inside it at the right size, then a scan ring fills while the guest holds still and the photo is taken by itself (the shutter button works any time). The **selfie light** turns the whole screen white around the circle, so the face stays lit while the camera adjusts; it is suggested when the frame is too dark.
- **Privacy**: selfies are processed in memory and never stored. Albums can turn their guest link off. Photos are served only through signed URLs from a private bucket that expire after 15 to 20 minutes (`apps/api/src/lib/storage.ts`); the app refetches lists that carry them every 10 minutes.
- **Owner dashboard**: album tiles with scan progress, library stats, guest search counts, recent imports and alerts (failed, duplicate, link off).
- **Album page**: a cover banner (the same image guests see and the QR poster carries), stats, upload, the guest link with QR code and a downloadable **QR poster** (A4 PNG: banner, album name, QR, link), imports, and a preview of recent photos.
- **Album cover / banner**: upload an image (JPEG/PNG/WebP, up to 15 MB), pick any processed photo, or fall back to the first photo. Stored as `albums.cover_key` (upload) or `cover_photo_id`.
- **Photo library** (`/app/albums/:id/photos`, its own page): a full navy gallery grouped by capture hour (or upload day), sorted by capture time (oldest/newest first) or upload time, with a size slider, infinite scroll, multi-select (bulk delete, set as cover), filters (all / needs attention) and a full-screen viewer. Capture time is the camera's EXIF `DateTimeOriginal`, shown as the camera's wall clock. Guests can switch their results between "Best match" and "In order".
- **Demo sample album**: "Try it free" creates "My first event" pre-filled with 18 sample photos from one rooftop party where the same people recur, so face matching has something to show. Files and licenses (Pexels): `apps/api/seed/first-event/`. They are copied server-side from `samples/first-event/` in the bucket; upload them once with `pnpm --filter @spottie/api samples:upload` (add `--reseed <albumId>…` to refill existing albums). Without them, demo albums start empty.

## Not built yet (roadmap)
- Selling the extra-storage add-on, and per-album paid unlocks for one-off events.
- Grouping faces into "people" per album (clustering), so organizers can browse by person.
- Watermarking and branded galleries for photographers (logo and colors on the guest page).
- Live events: photos stream in during the party and guests get notified when new photos of them arrive.
- OneDrive and WeTransfer importers. Rate limiting on public matching. Moderation for violence and other content beyond nudity.

## Architecture (short)
Three separately deployed apps: `apps/landing` (spottie.co, static marketing), `apps/webapp` (app.spottie.co, React + Vite) and `apps/api` (api.spottie.co, Hono + Better Auth + Prisma); shared UI and i18n live in `packages/ui`. The session cookie is shared across subdomains (`COOKIE_DOMAIN`). `workers/face` (Python, FastAPI + InsightFace) handles faces. Postgres with pgvector stores data and runs the job queue (`FOR UPDATE SKIP LOCKED`). Photos live in an S3-compatible bucket (a Railway Bucket in production, MinIO locally). See `README.md` and `DEPLOY.md`.
