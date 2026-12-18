#!/bin/sh
# Apply committed Prisma migrations. Railway runs this as the API's pre-deploy
# command; docker-compose runs it from the entrypoint (RUN_MIGRATIONS=true).
set -e
cd /app/db
prisma migrate deploy
