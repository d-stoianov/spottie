#!/usr/bin/env bash
# One-time Railway provisioning for spottie. Run from the repo root after
# `railway init` (new project) or `railway link` (existing project).
#
# Creates: Postgres (Railway's image ships pgvector), a "photos" Bucket, and two
# services from this repo: "api" (API + web) and "face" (Python face worker).
# Wires their variables with reference variables, points each service at its
# railway.json, and generates a public domain for the API.
#
# Usage: scripts/railway-setup.sh [github-owner/repo]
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

for svc in api face; do
  echo "→ Service '$svc'"
  if [ -n "$REPO" ]; then
    railway add --service "$svc" --repo "$REPO" --branch main --json >/dev/null || echo "  (exists?)"
  else
    railway add --service "$svc" --json >/dev/null || echo "  (exists?)"
  fi
done

WORKER_TOKEN="$(openssl rand -hex 24)"
S3_REFS=(
  "S3_ENDPOINT=\${{${BUCKET}.ENDPOINT}}"
  "S3_REGION=\${{${BUCKET}.REGION}}"
  "S3_BUCKET=\${{${BUCKET}.BUCKET}}"
  "S3_ACCESS_KEY_ID=\${{${BUCKET}.ACCESS_KEY_ID}}"
  "S3_SECRET_ACCESS_KEY=\${{${BUCKET}.SECRET_ACCESS_KEY}}"
  "S3_FORCE_PATH_STYLE=false"
)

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

echo "→ Public domain for api"
DOMAIN_JSON="$(railway domain --service api --port 3300 --json 2>/dev/null || true)"
DOMAIN="$(printf '%s' "$DOMAIN_JSON" | python3 -c 'import sys,json,re
t=sys.stdin.read(); m=re.search(r"[a-z0-9-]+\.up\.railway\.app", t); print(m.group(0) if m else "")')"
if [ -n "$DOMAIN" ]; then
  railway variables --service api --skip-deploys --set "APP_URL=https://$DOMAIN" --set "BETTER_AUTH_URL=https://$DOMAIN" >/dev/null
  echo "  https://$DOMAIN"
else
  echo "  Could not read the domain; set APP_URL and BETTER_AUTH_URL on 'api' to it."
fi

echo "→ Config-as-code paths"
STATUS="$(railway status --json)"
ids() { # print "<serviceId> <environmentId>" for a service name
  printf '%s' "$STATUS" | python3 -c '
import sys, json
data, name = json.load(sys.stdin), sys.argv[1]
svc = env = None
def walk(o, path=()):
    global svc, env
    if isinstance(o, dict):
        if o.get("name") == name and "id" in o and svc is None: svc = o["id"]
        if env is None and "environment" in path[-1:] and "id" in o: env = o["id"]
        for k, v in o.items(): walk(v, path + (k,))
    elif isinstance(o, list):
        for v in o: walk(v, path)
walk(data)
print(svc or "", env or "")' "$1"
}
for pair in "api:/apps/api/railway.json" "face:/workers/face/railway.json"; do
  svc="${pair%%:*}"; file="${pair#*:}"
  read -r SID EID <<<"$(ids "$svc")"
  if [ -n "$SID" ] && [ -n "$EID" ] && railway api \
      'mutation($s: String!, $e: String!, $f: String!) { serviceInstanceUpdate(serviceId: $s, environmentId: $e, input: { railwayConfigFile: $f }) }' \
      --raw-var "s=$SID" --raw-var "e=$EID" --raw-var "f=$file" >/dev/null 2>&1; then
    echo "  $svc → $file"
  else
    echo "  $svc: set Settings → Config-as-code → Railway config file = $file in the dashboard"
  fi
done

cat <<MSG

Done. Next:
  1. Optional: put GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.prod and run scripts/railway-env-push.sh
     (Google OAuth redirect URI: https://${DOMAIN:-<your-domain>}/api/auth/callback/google)
  2. Deploy: $( [ -n "$REPO" ] && echo "push to main" || echo "scripts/railway-deploy.sh" )
MSG
