#!/usr/bin/env bash
# Deploy both services from the local checkout (no GitHub needed).
# Usage: scripts/railway-deploy.sh [api|face]   (default: both)
set -euo pipefail
cd "$(dirname "$0")/.."
for svc in ${1:-api face}; do
  echo "→ railway up --service $svc"
  railway up --service "$svc" --detach
done
echo "Follow logs with: railway logs --service api   (or face)"
