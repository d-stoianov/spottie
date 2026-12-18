# spottie

**Stop scrolling. Start spotting.** Photographers upload an event, share one link or QR code, and every guest takes a selfie to get only the photos they're in.

- Product, capabilities, roadmap: [`docs/PRODUCT.md`](docs/PRODUCT.md)
- Brand (logo, lowercase spottie, photography, slogans): [`docs/BRAND.md`](docs/BRAND.md)
- UI direction and references: [`docs/design/DESIGN.md`](docs/design/DESIGN.md)
- Railway deployment: [`DEPLOY.md`](DEPLOY.md)

## Layout

```
apps/api         Hono API: Better Auth, albums, uploads, imports (Drive, Photos, Dropbox, iCloud, zip, links), matching; serves apps/web
apps/web         React + Vite + Tailwind v4 + TanStack Query
packages/db      Prisma 7 schema + migrations (Postgres + pgvector), shared client
packages/shared  zod schemas, DTO types, plan limits
workers/face     Python worker: NudeNet content filter, InsightFace (buffalo_l) faces + embeddings, /embed for selfies
docker/          runtime helpers for the API image (migrations, entrypoint)
scripts/         Railway setup / deploy / env push
```

How data flows: browser → presigned PUT → bucket → `jobs` row (`face.process`) → Python worker detects faces → `faces.embedding vector(512)`. A selfie → API → worker `/embed` → pgvector cosine search within the album → `match_sessions`.

## Local development

Requirements: Node 22+, pnpm 10, Docker, [uv](https://docs.astral.sh/uv/) (Python 3.12).

```bash
cp .env.example .env
pnpm install
pnpm infra:up          # Postgres (pgvector) on :5440, MinIO on :9010 (console :9011)
pnpm db:deploy         # apply migrations
pnpm worker:dev        # face worker on :8800 (first run downloads the ~300 MB model)
pnpm dev               # API on :3300, web on http://localhost:5173
```

The whole stack in containers (the production images): `docker compose --profile app up --build` → http://localhost:3300.

Schema changes: edit `packages/db/prisma/schema.prisma`, then `pnpm db:migrate`. The worker writes `photos`, `faces` and `jobs` with raw SQL, so keep those column names stable.

## Checks

```bash
pnpm typecheck
pnpm build
```
