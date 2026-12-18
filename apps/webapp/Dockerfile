# syntax=docker/dockerfile:1
# spottie web app (app.spottie.co): a Vite build served by Caddy. Build context: the repo root.
# Railway passes the service variables below as build args (Vite inlines them).

FROM node:22-bookworm-slim AS builder
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
# Every workspace manifest, so the frozen lockfile matches; the install is filtered.
COPY apps/api/package.json apps/api/
COPY apps/webapp/package.json apps/webapp/
COPY apps/landing/package.json apps/landing/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile --filter @spottie/webapp...
COPY apps/webapp apps/webapp
COPY packages/ui packages/ui
COPY packages/shared packages/shared
ARG VITE_API_URL
ARG VITE_LANDING_URL
ARG VITE_POSTHOG_KEY
ARG VITE_POSTHOG_HOST
RUN pnpm --filter @spottie/webapp build

FROM caddy:2-alpine
COPY docker/Caddyfile.webapp /etc/caddy/Caddyfile
COPY --from=builder /app/apps/webapp/dist /srv
EXPOSE 8080
