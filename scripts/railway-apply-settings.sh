#!/usr/bin/env bash
# Apply each service's build/deploy settings from its railway.json through the Railway API.
# (Railway no longer links railway.json files as "config as code", so these files are our
# source of truth and this script pushes them.) Run after railway-setup.sh, or after editing one.
#   scripts/railway-apply-settings.sh            all services
#   scripts/railway-apply-settings.sh webapp     one service
set -euo pipefail
cd "$(dirname "$0")/.."
file_for() { # bash 3 (macOS) has no associative arrays
  case "$1" in
    api) echo apps/api/railway.json ;; webapp) echo apps/webapp/railway.json ;;
    landing) echo apps/landing/railway.json ;; face) echo workers/face/railway.json ;;
    *) echo "unknown service: $1" >&2; exit 1 ;;
  esac
}
STATUS="$(railway status --json)"
for svc in ${1:-api webapp landing face}; do
  vars="$(STATUS="$STATUS" python3 - "$svc" "$(file_for "$svc")" <<'PY'
import json, os, sys
name, path = sys.argv[1], sys.argv[2]
st = json.loads(os.environ["STATUS"])
sid = next(e["node"]["id"] for e in st["services"]["edges"] if e["node"]["name"] == name)
eid = st["environments"]["edges"][0]["node"]["id"]
c = json.load(open(path)); b, d = c["build"], c["deploy"]
i = {"dockerfilePath": b["dockerfilePath"], "watchPatterns": b.get("watchPatterns", []), "rootDirectory": None,
     "healthcheckPath": d.get("healthcheckPath"), "healthcheckTimeout": d.get("healthcheckTimeout"),
     "restartPolicyType": d.get("restartPolicyType"), "restartPolicyMaxRetries": d.get("restartPolicyMaxRetries"),
     "preDeployCommand": d.get("preDeployCommand")}
print(json.dumps({"s": sid, "e": eid, "i": i}))
PY
)"
  printf '%s' "$vars" | railway api 'mutation($s: String!, $e: String!, $i: ServiceInstanceUpdateInput!) { serviceInstanceUpdate(serviceId: $s, environmentId: $e, input: $i) }' --variables @- --compact >/dev/null
  echo "  $svc ← $(file_for "$svc")"
done
