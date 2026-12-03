# ── Base: Node 22 Alpine + pnpm via corepack ──────────────────────────────────
FROM node:22-alpine AS base
RUN for attempt in 1 2 3; do \
      if apk update && apk upgrade --no-cache libcrypto3 libssl3 busybox busybox-binsh ssl_client && apk add --no-cache libc6-compat; then exit 0; fi; \
      sleep 2; \
    done; exit 1
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PNPM_HOME/bin:$PATH"
RUN corepack enable

# ── Stage: Download Prisma schema-engine ──────────────────────────────────────
FROM node:22-alpine AS engine-dl
RUN for attempt in 1 2 3; do \
      if apk update && apk upgrade --no-cache libcrypto3 libssl3 busybox busybox-binsh ssl_client; then exit 0; fi; \
      sleep 2; \
    done; exit 1
RUN npm install -g prisma@7.7.0 \
 && find /usr/local/lib/node_modules -name "schema-engine-linux-musl-openssl-3.0.x" -type f \
     | head -1 \
     | xargs cp -t /tmp/ \
 && test -f /tmp/schema-engine-linux-musl-openssl-3.0.x

# ── Stage 1: Install dependencies ─────────────────────────────────────────────
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml pnpm.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

# ── Stage 2: Build ────────────────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
# Copy schema-engine binary from engine-dl stage so prisma generate doesn't
# need to download it (avoids network flakes in CI).
COPY --from=engine-dl /tmp/schema-engine-linux-musl-openssl-3.0.x /usr/local/bin/prisma-schema-engine
RUN chmod 755 /usr/local/bin/prisma-schema-engine
ENV PRISMA_SCHEMA_ENGINE_BINARY=/usr/local/bin/prisma-schema-engine
COPY . .
# Set NODE_ENV before build so tree-shaking eliminates dev code paths.
ENV NODE_ENV=production
RUN pnpm exec prisma generate
RUN pnpm build

# ── Stage 3: Runner ───────────────────────────────────────────────────────────
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nestjs

# Install production deps fresh in runner — avoids broken pnpm symlinks from COPY.
# pnpm-lock.yaml is removed after install so Trivy doesn't scan it for false positives.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml pnpm.yaml ./
# O pnpm baixado pelo corepack só serve para este install; em runtime roda apenas
# node/prisma. Removido para não levar à imagem as dependências embutidas nele.
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --shamefully-hoist \
 && rm -f pnpm-lock.yaml pnpm-workspace.yaml pnpm.yaml \
 && chown -R nestjs:nodejs /pnpm \
 && chmod -R 750 /pnpm \
 && rm -rf /root/.cache/node/corepack

# Built code + generated Prisma client — owned by nestjs, not root.
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/lib/generated ./lib/generated
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma

# npm's own vendored deps (bundled with node:22-alpine) carry known CVEs.
# This image runs via pnpm/corepack only — npm/npx are never invoked.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

USER nestjs

EXPOSE 4004

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:4004/health || exit 1

CMD ["node", "dist/main"]