FROM node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY backend/package.json backend/package-lock.json ./backend/
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN npm --prefix backend ci && npm --prefix frontend ci

FROM dependencies AS builder
COPY backend ./backend
COPY frontend ./frontend
RUN npm --prefix backend run generate && npm --prefix frontend run build

FROM dependencies AS development
COPY backend ./backend
COPY frontend ./frontend
RUN npm --prefix backend run generate && mkdir -p /app/frontend/.next && chown -R node:node /app
USER node
WORKDIR /app/frontend
EXPOSE 3000
CMD ["npm", "run", "dev"]

FROM node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS migrator
WORKDIR /app/backend
COPY --from=dependencies /app/backend/node_modules ./node_modules
COPY backend/package.json ./package.json
COPY backend/scripts/migrate.ts ./scripts/migrate.ts
COPY backend/prisma/migrations ./prisma/migrations
USER node
CMD ["node_modules/.bin/tsx", "scripts/migrate.ts"]

FROM node:26-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS runtime
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=builder --chown=node:node /app/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /app/frontend/.next/static ./frontend/.next/static
COPY --from=builder --chown=node:node /app/frontend/public ./frontend/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/business/health',{signal:AbortSignal.timeout(3000)}).then(async r=>{const b=await r.json();process.exit(r.ok&&b.status==='ok'&&b.service==='dences'?0:1)}).catch(()=>process.exit(1))"]
CMD ["node", "frontend/server.js"]
