FROM node:26-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS secure-base
COPY infra/docker/prepare-node.sh /tmp/prepare-node.sh
RUN bash /tmp/prepare-node.sh && rm /tmp/prepare-node.sh

FROM secure-base AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY backend/package.json backend/package-lock.json ./backend/
COPY frontend/package.json frontend/package-lock.json ./frontend/
COPY scripts/container-locks.mjs ./scripts/container-locks.mjs
RUN node scripts/container-locks.mjs prepare backend && node scripts/container-locks.mjs prepare frontend \
 && pnpm --dir backend import --config.auto-install-peers=false \
 && pnpm --dir backend install --frozen-lockfile --ignore-scripts --config.node-linker=hoisted --config.auto-install-peers=false \
 && node scripts/container-locks.mjs verify backend \
 && pnpm --dir frontend import --config.auto-install-peers=false \
 && pnpm --dir frontend install --frozen-lockfile --ignore-scripts --config.node-linker=hoisted --config.auto-install-peers=false \
 && node scripts/container-locks.mjs verify frontend

FROM dependencies AS builder
COPY backend ./backend
COPY frontend ./frontend
RUN pnpm --dir backend run generate && pnpm --dir frontend run build

FROM dependencies AS development
COPY backend ./backend
COPY frontend ./frontend
RUN pnpm --dir backend run generate && mkdir -p /app/frontend/.next && chown -R node:node /app
USER node
WORKDIR /app/frontend
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "dev", "--hostname", "0.0.0.0"]

FROM secure-base AS migrator
WORKDIR /app/backend
COPY --from=dependencies /app/backend/node_modules ./node_modules
COPY backend/package.json ./package.json
COPY backend/scripts/migrate.ts ./scripts/migrate.ts
COPY backend/prisma/migrations ./prisma/migrations
USER node
CMD ["node_modules/.bin/tsx", "scripts/migrate.ts"]

FROM secure-base AS runtime
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=builder --chown=node:node /app/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /app/frontend/.next/static ./frontend/.next/static
COPY --from=builder --chown=node:node /app/frontend/public ./frontend/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/business/health',{signal:AbortSignal.timeout(3000)}).then(async r=>{const b=await r.json();process.exit(r.ok&&b.status==='ok'&&b.service==='dences'?0:1)}).catch(()=>process.exit(1))"]
CMD ["node", "frontend/server.js"]
