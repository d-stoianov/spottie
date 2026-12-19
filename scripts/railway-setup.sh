#!/usr/bin/env bash
# One-time Railway provisioning for spottie. Run from the repo root after
# `railway init` (new project) or `railway link` (existing project).
#
# Creates: Postgres (Railway's image ships pgvector), a "photos" Bucket, and four
# services from this repo: "api" (api.spottie.co), "webapp" (app.spottie.co),
# "landing" (spottie.co) and "face" (Python face worker, private).
# Wires their variables with reference variables, applies the build/deploy settings
# from .railway/railway.ts (`railway config apply`) and sets up the domains.
#
# Usage: [ROOT_DOMAIN=spottie.co] scripts/railway-setup.sh [github-owner/repo]
#   With ROOT_DOMAIN, adds custom domains (ROOT_DOMAIN, app., api.) and prints the DNS
#   records to create; without it, uses Railway-generated *.up.railway.app domains.
#   With a repo, both services deploy from GitHub on every push to main.
#   Without one, deploy from your machine with scripts/railway-deploy.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="${1:-}"
BUCKET=photos

railway status >/dev/null || { echo "Link a project first: railway init  (or railway link)" >&2; exit 1; }

echo "→ Postgres"
railway add --database postgres --json >/dev/null || echo "  (exists?)"
echo "→ Bucket '$BUCKET'"
railway bucket create "$BUCKET" --region "${BUCKET_REGION:-ams}" --json >/dev/null || echo "  (exists?)"

for svc in api webapp landing face; do
  echo "→ Service '$svc'"
  if [ -n "$REPO" ]; then
    railway add --service "$svc" --repo "$REPO" --branch main --json >/dev/null || echo "  (exists?)"
  else
    railway add --service "$svc" --json >/dev/null || echo "  (exists?)"
  fi
done

WORKER_TOKEN="$(openssl rand -hex 24)"
# Bucket reference variables (${{photos.ENDPOINT}}…) don't resolve for Railway Buckets,
# so read the bucket's S3 credentials and set the values directly.
S3_REFS=()
while IFS= read -r kv; do S3_REFS+=("$kv"); done < <(railway bucket credentials --bucket "$BUCKET" --json | python3 -c '
import json, sys
c = json.load(sys.stdin)
for k, v in [("S3_ENDPOINT", c["endpoint"]), ("S3_REGION", c["region"]), ("S3_BUCKET", c["bucketName"]),
             ("S3_ACCESS_KEY_ID", c["accessKeyId"]), ("S3_SECRET_ACCESS_KEY", c["secretAccessKey"]),
             ("S3_FORCE_PATH_STYLE", "false" if c.get("urlStyle") == "virtual-host" else "true")]:
    print(f"{k}={v}")')

echo "→ Variables: face"
args=(--set "DATABASE_URL=\${{Postgres.DATABASE_URL}}" --set "PORT=8800" --set "WORKER_CONCURRENCY=2" --set "WORKER_TOKEN=$WORKER_TOKEN")
for kv in "${S3_REFS[@]}"; do args+=(--set "$kv"); done
railway variables --service face --skip-deploys "${args[@]}" >/dev/null

echo "→ Variables: api"
args=(
  --set "DATABASE_URL=\${{Postgres.DATABASE_URL}}"
  --set "PORT=3300"
  --set "WORKER_TOKEN=\${{face.WORKER_TOKEN}}"
  --set "FACE_WORKER_URL=http://\${{face.RAILWAY_PRIVATE_DOMAIN}}:8800"
  --set "S3_CONFIGURE_CORS=true"
  --set "BETTER_AUTH_SECRET=$(openssl rand -base64 32)"
)
for kv in "${S3_REFS[@]}"; do args+=(--set "$kv"); done
railway variables --service api --skip-deploys "${args[@]}" >/dev/null

echo "→ Domains"
domain_for() { # <service> <custom host or empty> → prints the public host
  local out
  if [ -n "$2" ]; then out="$(railway domain "$2" --service "$1" --json 2>&1 || true)"; echo "$out" >&2; echo "$2"
  else out="$(railway domain --service "$1" --json 2>/dev/null || true)"
    printf '%s' "$out" | python3 -c 'import sys,re; m=re.search(r"[a-z0-9-]+\.up\.railway\.app", sys.stdin.read()); print(m.group(0) if m else "")'
  fi
}
ROOT="${ROOT_DOMAIN:-}"
API_HOST="$(domain_for api "${ROOT:+api.$ROOT}")"
APP_HOST="$(domain_for webapp "${ROOT:+app.$ROOT}")"
LANDING_HOST="$(domain_for landing "$ROOT")"
echo "  landing https://$LANDING_HOST · webapp https://$APP_HOST · api https://$API_HOST"

echo "→ Variables: URLs"
api_args=(--set "APP_URL=https://$APP_HOST" --set "BETTER_AUTH_URL=https://$API_HOST" --set "LANDING_URL=https://$LANDING_HOST")
# One session cookie for app. and api.; only possible on a shared custom domain.
[ -n "$ROOT" ] && api_args+=(--set "COOKIE_DOMAIN=$ROOT")
railway variables --service api --skip-deploys "${api_args[@]}" >/dev/null
# Vite inlines these at build time (the Dockerfiles declare them as ARGs).
railway variables --service webapp --skip-deploys --set "VITE_API_URL=https://$API_HOST" --set "VITE_LANDING_URL=https://$LANDING_HOST" >/dev/null
railway variables --service landing --skip-deploys --set "VITE_APP_URL=https://$APP_HOST" >/dev/null

echo "→ Build and deploy settings (.railway/railway.ts)"
railway config apply --yes

cat <<MSG

Done. Next:
  1. Optional: put GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.prod and run scripts/railway-env-push.sh
     (Google OAuth redirect URI: https://${API_HOST:-<api-host>}/api/auth/callback/google)
  2. Deploy: $( [ -n "$REPO" ] && echo "push to main" || echo "scripts/railway-deploy.sh" )
MSG
