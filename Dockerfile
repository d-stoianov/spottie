# syntax=docker/dockerfile:1
# ─────────────────────────────────────────────────────────────────────────────
# spottie API + web: one image. The Hono API (apps/api) serves the built React
# app (apps/web) from the same origin, so auth cookies need no CORS setup.
# The face worker has its own image (workers/face/Dockerfile).
#
#   deps     install the workspace (cached on manifests + lockfile)
#   builder  build web (Vite) and api (tsup), then `pnpm deploy` prod deps
#   runner   slim runtime (DEFAULT / last stage)
# ─────────────────────────────────────────────────────────────────────────────

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* && corepack enable
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
# @spottie/db's postinstall runs `prisma generate`, which needs the schema + config.
COPY packages/db/prisma packages/db/prisma
COPY packages/db/prisma.config.ts packages/db/
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
RUN pnpm --filter @spottie/web build \
  && pnpm --filter @spottie/api build \
  && pnpm --filter @spottie/api deploy --prod --legacy /out

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3300 WEB_DIST=/app/public
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g prisma@7 && npm cache clean --force
COPY --from=builder /out/node_modules ./node_modules
COPY --from=builder /out/package.json ./package.json
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/web/dist ./public
# Self-contained migration toolkit: schema, migrations, zero-dependency config.
COPY --from=builder /app/packages/db/prisma ./db/prisma
COPY docker/prisma.config.ts ./db/prisma.config.ts
COPY docker/migrate.sh docker/entrypoint.sh /app/docker/
RUN chmod +x /app/docker/*.sh && chown -R node:node /app
USER node
EXPOSE 3300
ENTRYPOINT ["/app/docker/entrypoint.sh"]
CMD ["node", "dist/index.js"]
