#!/bin/sh
set -e
if [ "${RUN_MIGRATIONS}" = "true" ]; then
  /app/docker/migrate.sh
fi
exec "$@"
