# spot.me

Read first: `docs/PRODUCT.md` (what it does), `docs/BRAND.md` (lowercase **spot.me**, magnifier+person mark, slogans), `docs/design/DESIGN.md` (UI must follow the two references in `docs/design/references/`; the old editorial/serif look was rejected).

- Monorepo: pnpm workspaces + turbo. API `apps/api` (Hono, ESM, bundled by tsup with workspace packages inlined). Web `apps/web` (Vite, React 19, react-router 8, Tailwind v4 tokens in `src/index.css`). DB `packages/db` (Prisma 7, `prisma-client` generator). Shared `packages/shared`.
- The Python worker (`workers/face`, uv) shares the DB: raw SQL on `photos`, `faces`, `jobs`. The queue SQL is duplicated in `apps/api/src/lib/jobs.ts` and `workers/face/src/spotme_face/jobs.py`; change both together.
- Do not add an HNSW index via raw SQL: Prisma would try to drop it on the next `migrate dev`. Matching is an exact per-album scan.
- Railway: per-service `railway.json` (`apps/api/`, `workers/face/`), both built from the repo root. See `DEPLOY.md`.
- Verify UI changes in the browser against the references. Verify the backend with `docker compose --profile app up --build` plus a selfie match.
