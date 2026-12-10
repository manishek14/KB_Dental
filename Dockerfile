# Banafsheh Dental Clinic — Next.js frontend (web service)
# Multi-stage build producing the Next.js "standalone" output served by node.
# Package management: pnpm (see package.json "packageManager" + pnpm-lock.yaml).

FROM node:22-alpine AS base
# corepack ships with Node and reads "packageManager" from package.json,
# pinning the exact pnpm version the project was developed with.
RUN corepack enable

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Prisma client generation + build-time placeholder URL (no DB access at build:
# every data route is force-dynamic). The placeholder database still needs the
# SCHEMA — homepage prerendering reads the news tables (Prisma-managed content),
# and an empty schemaless file would fail the export with P2021.
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm run db:generate \
  && DATABASE_URL="file:/tmp/build.db" node node_modules/prisma/build/index.js db push --skip-generate --schema prisma/schema.prisma \
  && DATABASE_URL="file:/tmp/build.db" pnpm run build

FROM node:22-alpine AS runner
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
