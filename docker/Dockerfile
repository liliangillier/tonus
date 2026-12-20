# syntax=docker/dockerfile:1
# Build context: repository root (see compose.yaml).

FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /repo

# Dependencies first, for layer caching.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @libero/web build \
 && pnpm --filter @libero/server build \
 && pnpm --filter @libero/server deploy --prod /out


FROM node:24-alpine
RUN apk add --no-cache tzdata
ENV NODE_ENV=production \
    TZ=Europe/Paris \
    PORT=3000 \
    DATA_DIR=/data \
    BACKUP_DIR=/data/backups \
    WEB_DIST=/app/web
WORKDIR /app

COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist
COPY --from=build /repo/apps/web/dist ./web

RUN mkdir -p /data/backups && chown -R node:node /data
USER node
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "--disable-warning=ExperimentalWarning", "dist/main.js"]
