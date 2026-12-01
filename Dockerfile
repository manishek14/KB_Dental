# Banafsheh Dental Clinic — Next.js frontend (web service)
# Multi-stage build producing the Next.js "standalone" output served by bun.

FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1 AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Prisma client generation + build-time placeholder URL (no DB access at build:
# every data route is force-dynamic).
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run db:generate \
  && DATABASE_URL="file:/tmp/build.db" bun run build

FROM oven/bun:1 AS runner
WORKDIR /app
ENV NODE_ENV=production \
    DATABASE_URL=file:/app/db/custom.db

# Standalone server (already contains .next/static + public via the build script)
COPY --from=builder /app/.next/standalone ./
# Prisma schema + a full dependency tree copy kept aside for the Prisma CLI
# (the standalone bundle ships only the client, not `prisma db push`).
COPY --from=builder /app/prisma ./prisma
COPY --from=deps /app/node_modules ./node_modules_deps
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
