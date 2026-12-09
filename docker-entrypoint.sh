#!/bin/sh
# Web service entrypoint: sync the Prisma schema to the mounted SQLite volume,
# then serve the Next.js standalone server.
set -e

mkdir -p /app/db

echo "[web-entrypoint] prisma db push..."
node /app/node_modules_deps/prisma/build/index.js db push \
  --skip-generate --schema /app/prisma/schema.prisma

echo "[web-entrypoint] starting Next.js standalone server on :3000"
exec node /app/server.js
