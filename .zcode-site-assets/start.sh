#!/usr/bin/env bash
# ZCode Sites start.sh — Banafsheh Dental (Next.js standalone).
# Foreground on 0.0.0.0:3000. No install/build/download at runtime.
#
# NOTE: `set -e` is deliberately NOT used. The cloud container (CAExited)
# must never die because of an optional pre-flight step (mkdir fallback,
# schema bootstrap); the only command that may terminate the container is
# the server itself.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

echo "[start] container boot $(date -u +%Y-%m-%dT%H:%M:%SZ) node=$(node -v 2>&1)"

export NODE_ENV=production
export PORT="${PORT:-3000}"
# Different frameworks read different variables for the bind address; set all.
export HOST=0.0.0.0 HOSTNAME=0.0.0.0
# The instance has 1 GB; leave headroom for non-heap memory.
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=768}"

# Writable but temporary storage. If the platform mount is not ready yet,
# fall back to a temp dir instead of dying.
export DATA_DIR="${DATA_DIR:-$PWD/data}"
if ! mkdir -p "$DATA_DIR" 2>/dev/null; then
  DATA_DIR="$(mktemp -d)"
  export DATA_DIR
  echo "[start] WARN: DATA_DIR mount failed, using $DATA_DIR"
fi

# The cloud runtime never receives .env files: provide safe runtime config
# here. SQLite lives in DATA_DIR with an EMPTY bootstrapped schema (DDL only,
# no data is shipped in the package), so Prisma-backed routes render honest
# empty states instead of crashing on a missing database file.
export DATABASE_URL="file:${DATA_DIR}/custom.db"
# next-auth v4 requires a secret; a per-boot random one is fine for a preview
# (sessions do not survive an instance recycle, which is expected here).
export NEXTAUTH_SECRET="${NEXTAUTH_SECRET:-$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')}"
export NEXTAUTH_URL="${NEXTAUTH_URL:-http://localhost:${PORT}}"

# Orchard Core backend (URL2). The ZCode Sites runtime never receives .env
# files (build-stage.sh strips them), so the backend base URL is baked in
# here — overridable through the platform dashboard env without code changes.
# Without it the app falls back to http://127.0.0.1:3005/orchard (see
# src/lib/api/orchard-server.ts), which is correct ONLY when the Orchard
# process shares this container — it does NOT in the ZCode Sites package
# (build-stage.sh removes backend/), and every clinic call would silently
# point at the web container itself.
export ORCHARD_BASE_URL="${ORCHARD_BASE_URL:-https://k133pa3kb6x1-d.space-z.ai/orchard}"
# Bound every Orchard upstream call (see src/lib/api/orchard-server.ts) tighter
# than the 10s code default: during the 90s cloud warmup window every server
# render must fail FAST when the backend space is unreachable, or pages hang
# instead of degrading gracefully.
export ORCHARD_FETCH_TIMEOUT_MS="${ORCHARD_FETCH_TIMEOUT_MS:-4000}"

# Bootstrap the empty SQLite schema (idempotent; skips existing databases).
node db/boot-db.mjs || echo "[start] WARN: db bootstrap failed (continuing)"

# Next.js standalone server (bundles its own trimmed node_modules).
exec node server.js
