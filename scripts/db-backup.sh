#!/usr/bin/env bash
# Safe online backup of the Prisma SQLite database (db/custom.db).
#
# Uses the SQLite "backup API" via python3's sqlite3 module — consistent even
# while the app is writing (handles WAL properly), no sqlite3 CLI required.
#
# Usage:
#   bash scripts/db-backup.sh [target-dir]
# Default target: ./backups/db (git-ignored). Filename: custom-YYYYmmdd-HHMMSS.db
#
# Restore: stop the app, copy the backup over db/custom.db, remove the
# companion -wal/-shm files if present, then start the app. See
# docs/PRODUCTION-RUNBOOK.md for the full procedure.
set -euo pipefail

cd "$(dirname "$0")/.."

DB_PATH="${DATABASE_URL:-}"
# Prisma URLs look like file:./db/custom.db — strip the scheme and resolve.
if [ -n "$DB_PATH" ] && [ "${DB_PATH#file:}" != "$DB_PATH" ]; then
  DB_PATH="${DB_PATH#file:}"
fi
DB_PATH="${DB_PATH:-db/custom.db}"

if [ ! -f "$DB_PATH" ]; then
  # No database yet: there is nothing to back up. Exiting 0 here is required
  # so that `db:push` (db-backup.sh && prisma db push) can bootstrap a fresh
  # database — this is exactly what the deployment build step
  # (.zscripts/database-runtime-build.sh) relies on when the workspace has no
  # db/custom.db (it is git-ignored by design). Exiting 1 here previously
  # aborted the whole platform build and produced the "deploy failed" page.
  echo "NOTE: database file not found: $DB_PATH — skipping backup (nothing to back up); prisma db push will create it."
  exit 0
fi

TARGET_DIR="${1:-backups/db}"
mkdir -p "$TARGET_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$TARGET_DIR/$(basename "$DB_PATH" .db)-$STAMP.db"

python3 - "$DB_PATH" "$TARGET" <<'PY'
import sqlite3, sys
src, dst = sys.argv[1], sys.argv[2]
source = sqlite3.connect(src)
target = sqlite3.connect(dst)
with target:
    source.backup(target)
target.close()
source.close()
print(f"backup written: {dst}")
PY

chmod 600 "$TARGET"
echo "Restore: stop the app, copy this file over the live db, remove -wal/-shm, restart."
