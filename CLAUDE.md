# spottie

Read first: `docs/PRODUCT.md` (what it does), `docs/BRAND.md` (lowercase **spottie**, Navy · coral, "peek" mark, Baloo 2 headings, slogans), `docs/design/DESIGN.md` (UI must follow the two references in `docs/design/references/`; the old editorial/serif look was rejected; no purple backdrop). `docs/I18N.md`: every UI string goes through `t()`, in 6 languages; run `pnpm --filter @spottie/ui i18n:check`.

- Monorepo: pnpm workspaces + turbo. Three separately deployed apps: `apps/landing` (spottie.co, static marketing site, no API calls), `apps/webapp` (app.spottie.co; Vite, React 19, react-router 8; routes at the root) and `apps/api` (api.spottie.co; Hono, ESM, bundled by tsup with workspace packages inlined). Shared brand UI, Tailwind v4 tokens (`packages/ui/src/styles.css`) and i18n live in `packages/ui`. DB `packages/db` (Prisma 7, `prisma-client` generator). Shared `packages/shared`.
- The Python worker (`workers/face`, uv) shares the DB: raw SQL on `photos`, `faces`, `jobs`. The queue SQL is duplicated in `apps/api/src/lib/jobs.ts` and `workers/face/src/spottie_face/jobs.py`; change both together.
- Do not add an HNSW index via raw SQL: Prisma would try to drop it on the next `migrate dev`. Matching is an exact per-album scan.
- Railway: four services (landing, webapp, api, face), each built from the repo root with its own Dockerfile; settings live in each app's `railway.json` and are applied with `scripts/railway-apply-settings.sh` (Railway no longer links config files). Every push to `main` deploys. See `DEPLOY.md`.
- Verify UI changes in the browser against the references. Verify the backend with `docker compose --profile app up --build` plus a selfie match.
