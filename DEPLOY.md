# Deploying spottie to Railway

Four pieces in one Railway project:

- **Postgres**: Railway's Postgres image ships pgvector 0.8 (verified), and the first migration runs `CREATE EXTENSION vector`.
- **photos**: a Railway Bucket (S3-compatible, private; images go out as presigned URLs).
- **api**: `Dockerfile` at the repo root (API + built web app), config in `apps/api/railway.json`. The pre-deploy step runs `prisma migrate deploy`. Health check: `/api/health`.
- **face**: `workers/face/Dockerfile`, config in `workers/face/railway.json`. The model is baked into the image. Health check: `/health`.

Both services build from the **repo root** (leave Root Directory empty). Each points at its own config file (`railwayConfigFile`), which the setup script sets for you.

## First deploy

```bash
railway login
railway init                             # or: railway link <project-id>
scripts/railway-setup.sh d-stoianov/spottie   # with GitHub auto-deploys; omit the repo to deploy from local
scripts/railway-deploy.sh                # only when not deploying from GitHub
```

`railway-setup.sh` creates Postgres, the `photos` bucket and the `api`/`face` services. It wires all variables through reference variables (`${{Postgres.DATABASE_URL}}`, `${{photos.ENDPOINT}}`, `${{face.RAILWAY_PRIVATE_DOMAIN}}`, …), generates a shared `WORKER_TOKEN` and `BETTER_AUTH_SECRET`, sets the config-file paths, and creates the public domain with `APP_URL`.

The API talks to the worker over the private network (`http://face.railway.internal:8800`). The worker binds a dual-stack socket for this.

### Bucket CORS
After the first deploy, upload the demo sample photos once (otherwise "Try it free" albums start empty): `railway run pnpm --filter @spottie/api samples:upload`.

Browsers upload straight to the bucket. With `S3_CONFIGURE_CORS=true` (set by the script), the API applies a CORS rule for `APP_URL` on boot. Alternatives: bucket → Settings → **Browser access (CORS)**, or `pnpm --filter @spottie/api storage:cors` with production variables (`railway run …`).

### Google sign-in, Drive and Photos import (optional)
1. Google Cloud console → OAuth client (Web). Redirect URI: `https://<APP_URL>/api/auth/callback/google`.
2. Enable the **Google Drive API** and the **Google Photos Picker API**. The app asks for `drive.readonly` or `photospicker.mediaitems.readonly` only when a user connects that source. Public launch needs Google's OAuth verification for these scopes.
Dropbox and iCloud imports need no keys: they read public shared links.
3. Put `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.prod` (see `.env.prod.example`) → `scripts/railway-env-push.sh` → redeploy `api`.

### Custom domain
`railway domain spottie.app --service api` (or any domain), then update `APP_URL` and `BETTER_AUTH_URL` on `api`. The CORS rule follows on the next boot.

## Variables reference

| Variable | api | face | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | ✓ | ✓ | `${{Postgres.DATABASE_URL}}` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | ✓ | ✓ | bucket references |
| `S3_FORCE_PATH_STYLE` | ✓ | ✓ | `false` on Railway, `true` for MinIO |
| `WORKER_TOKEN` | ✓ | ✓ | shared secret for `/embed` |
| `FACE_WORKER_URL` | ✓ | | `http://${{face.RAILWAY_PRIVATE_DOMAIN}}:8800` |
| `APP_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` | ✓ | | public origin + auth secret |
| `S3_CONFIGURE_CORS` | ✓ | | apply bucket CORS on boot |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | ✓ | | optional |
| `PORT` | 3300 | 8800 | |
| `WORKER_CONCURRENCY` | | ✓ | job threads per worker (default 1) |
| `NSFW_FILTER`, `NSFW_THRESHOLD`, `NSFW_LABELS` | | ✓ | content filter (on, 0.65, explicit NudeNet labels) |

## Scaling
- Face throughput: raise the `face` service's CPU, `WORKER_CONCURRENCY`, or replicas. Jobs are claimed with `FOR UPDATE SKIP LOCKED`, so replicas never double-process.
- The API runs the import job loop in-process. For several API replicas this is still safe (same locking), or set `RUN_JOBS=false` on all but one.

## Operations
- Logs: `railway logs --service api` / `--service face`
- DB shell: `railway connect Postgres`
- Failed jobs: `select queue, last_error, count(*) from jobs where status='FAILED' group by 1,2;`
