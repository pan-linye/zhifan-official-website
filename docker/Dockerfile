# Stage 1: Build static frontend bundles
FROM node:22-alpine AS builder
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY index.html news-admin.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY content ./content
COPY server ./server
COPY src ./src
RUN pnpm build

# Stage 2: Lean production runtime
FROM node:22-alpine AS runtime
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production \
    SITE_HOST=0.0.0.0 \
    SITE_PORT=8788
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile && pnpm store prune
COPY --from=builder /app/dist ./dist
COPY content ./content
COPY server ./server
RUN mkdir -p /app/.data && chown -R node:node /app
USER node
EXPOSE 8788
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8788/api/site').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/site.mjs"]
