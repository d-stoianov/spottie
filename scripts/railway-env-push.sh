#!/usr/bin/env bash
# Push the variables in .env.prod to a Railway service (no redeploy per key).
# Usage: scripts/railway-env-push.sh [env-file] [service]
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:-.env.prod}"
SERVICE="${2:-api}"
[ -f "$FILE" ] || { echo "missing $FILE (copy .env.prod.example)" >&2; exit 1; }

args=()
while IFS= read -r line; do
  key="${line%%=*}"
  value="${line#*=}"
  value="${value%%#*}"                                  # strip trailing comment
  value="$(printf '%s' "$value" | sed -e 's/[[:space:]]*$//')"
  [ -n "$value" ] && args+=(--set "$key=$value")
done < <(grep -E '^[A-Z_][A-Z0-9_]*=' "$FILE")

[ ${#args[@]} -gt 0 ] || { echo "No values set in $FILE"; exit 0; }
echo "Setting ${#args[@]} variables on '$SERVICE'..."
railway variables --service "$SERVICE" --skip-deploys "${args[@]}" >/dev/null
echo "Done. Redeploy with: scripts/railway-deploy.sh $SERVICE  (or push to main)"
