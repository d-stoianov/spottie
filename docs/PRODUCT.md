# spot.me: product context

## One line
**spot.me finds you in the event photos.** A photographer uploads the whole party, wedding or conference. Each guest takes one selfie and instantly gets only the photos they're in, with no scrolling through 2,000 pictures of other people.

## The problem
After every event the same thing happens. Someone shares a 1,500-photo Google Drive folder, and every guest scrolls through all of it squinting for their own face. Most give up after page three. Photographers get messages like "can you send me the ones I'm in?" for weeks.

## Who it's for
- **Photographers** (weddings, parties, corporate events, sports, festivals): deliver photos in a way guests love, and get credit and repeat bookings.
- **Event organizers and venues**: one QR code on the table card or the screen, and everyone gets their photos.
- **Guests** (no account, no app): open a link, take a selfie, download your photos.

## How it works
1. **Create an album** for the event (name, date).
2. **Bring the photos**: drag in thousands of photos or whole folders, upload a zip, paste a Google Drive folder link, or paste a list of image URLs.
3. **spot.me scans every face** in the background. Each face becomes a private numeric face signature (512-d ArcFace embedding). Duplicates are detected and photos without faces are flagged.
4. **Share one link or QR code** (`/a/<album>`).
5. **Guests take a selfie.** It is compared against every face in the album in under a second, and the guest sees "You're in 14 photos" with a one-tap zip download.

## Capabilities (built)
- **Accounts**: email + password and Google sign-in (Better Auth). There is also an **anonymous demo**: "Try it free, no signup" creates a temporary account with one album. Signing up later keeps the album.
- **Plans** (`packages/shared/src/plans.ts`):
  - Demo: 1 album, 50 photos, browser uploads only.
  - Free: 3 albums, 500 photos each, all imports.
  - Pro: unlimited albums, 20,000 photos each. Set manually for now; billing comes later.
- **Uploads**: go directly from the browser to storage (presigned URLs), in parallel and in batches, with progress, folder drag-and-drop, and JPEG/PNG/WebP/HEIC up to 40 MB.
- **Imports** run as background jobs with live progress:
  - Google Drive folder, recursive, using a read-only Drive scope.
  - Zip archive up to 5 GB, unpacked on the server.
  - A list of public image URLs, with SSRF protection.
- **Face processing** (Python worker, InsightFace buffalo_l): EXIF rotation, thumbnails, SHA-256 duplicate detection, a face quality filter, and retries on failure.
- **Matching**: exact cosine search with pgvector over one album. Each album has a configurable strictness threshold. Close-up selfies are handled with a padded retry.
- **Guest experience**: no account, a camera with a face guide or a photo upload, a results gallery, single-photo download, and download-all as a zip. Match sessions persist, so the link can be revisited.
- **Privacy**: selfies are processed in memory and never stored. Albums can turn their guest link off. Photos are served only through short-lived signed URLs from a private bucket.
- **Owner dashboard**: album tiles with scan progress, library stats, guest search counts, recent imports, alerts (failed, duplicate, link off), and a dark photo library with filters, an info panel, cover selection and delete.

## Not built yet (roadmap)
- Billing for Pro (Stripe), plus per-album paid unlocks for one-off events.
- Grouping faces into "people" per album (clustering), so organizers can browse by person.
- Watermarking and branded galleries for photographers (logo and colors on the guest page).
- Live events: photos stream in during the party and guests get notified when new photos of them arrive.
- Dropbox, OneDrive and Google Photos importers. NSFW filtering. Rate limiting on public matching.

## Architecture (short)
`apps/web` (React + Vite) is served by `apps/api` (Hono + Better Auth + Prisma). `workers/face` (Python, FastAPI + InsightFace) handles faces. Postgres with pgvector stores data and runs the job queue (`FOR UPDATE SKIP LOCKED`). Photos live in an S3-compatible bucket (a Railway Bucket in production, MinIO locally). See `README.md` and `DEPLOY.md`.
