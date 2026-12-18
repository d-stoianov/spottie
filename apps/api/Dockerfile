# syntax=docker/dockerfile:1
# ─────────────────────────────────────────────────────────────────────────────
# spottie API (api.spottie.co). Build context: the repo root.
# The web app and landing site have their own images (apps/webapp, apps/landing),
# and so does the face worker (workers/face).
#
#   deps     install the API's part of the workspace (cached on manifests + lockfile)
#   builder  build the api (tsup), then `pnpm deploy` prod deps
#   runner   slim runtime (DEFAULT / last stage)
# ─────────────────────────────────────────────────────────────────────────────

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* && corepack enable
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
# Every workspace manifest, so the frozen lockfile matches; the install is filtered.
COPY apps/api/package.json apps/api/
COPY apps/webapp/package.json apps/webapp/
COPY apps/landing/package.json apps/landing/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
# @spottie/db's postinstall runs `prisma generate`, which needs the schema + config.
COPY packages/db/prisma packages/db/prisma
COPY packages/db/prisma.config.ts packages/db/
RUN pnpm install --frozen-lockfile --filter @spottie/api...

FROM deps AS builder
COPY . .
RUN pnpm --filter @spottie/api build \
  && pnpm --filter @spottie/api deploy --prod --legacy /out

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3300
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g prisma@7 && npm cache clean --force
COPY --from=builder /out/node_modules ./node_modules
COPY --from=builder /out/package.json ./package.json
COPY --from=builder /app/apps/api/dist ./dist
# Self-contained migration toolkit: schema, migrations, zero-dependency config.
COPY --from=builder /app/packages/db/prisma ./db/prisma
COPY docker/prisma.config.ts ./db/prisma.config.ts
COPY docker/migrate.sh docker/entrypoint.sh /app/docker/
RUN chmod +x /app/docker/*.sh && chown -R node:node /app
USER node
EXPOSE 3300
ENTRYPOINT ["/app/docker/entrypoint.sh"]
CMD ["node", "dist/index.js"]
