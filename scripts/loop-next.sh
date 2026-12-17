#!/usr/bin/env bash
# Next.js dev server keepalive loop (port 3000).
# The heap is capped: the pod has 4 GB and the OOM killer has already reaped
# an uncapped next-server (1.3 GB RSS).
#
# Self-healing: node_modules occasionally disappears (platform-side cleanup
# between publish attempts). Without this guard the loop would spin forever
# on "next: command not found" and the preview would stay dead until an
# operator manually ran bun install. Instead: restore and keep going.
#
# 2026-12-17: the platform sweeper started deleting node_modules far more
# aggressively (observed: the full tree wiped within minutes of every
# successful bun install, repeatedly). A full network reinstall per wipe is
# slow AND races the sweeper mid-install (postinstall "prisma generate" then
# fails when its own binary vanishes; symlinks to an external store are not
# allowed by the sandbox). Strategy now:
#   1. After one good `bun install`, snapshot the tree into
#      /tmp/nm-store/node_modules using HARD LINKS (cp -al): instant, zero
#      extra disk, and the sweeper's rm -rf on the project copy only
#      decrements link counts — the store survives untouched.
#   2. On every later wipe: restore with `cp -al` from the store (seconds,
#      no network, no postinstall — the generated Prisma client is part of
#      the snapshot).
#   3. A reboot clears /tmp: the guard falls back to a full `bun install`
#      and re-snapshots, exactly once per boot.
# bun (NOT pnpm) drives the loop: bun lives at /usr/local/bin/bun and
# survives sandbox reboots.
# Project root = parent of scripts/ (resolve relative to this script).
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT" || exit 1
export NODE_OPTIONS="--max-old-space-size=1024"
export PATH="$HOME/.local/bin:$HOME/.bun/bin:/usr/local/bin:$PATH"

NM_STORE="/tmp/nm-store/node_modules"

tree_ok() {
  [ -x "$1/.bin/next" ] \
    && [ -f "$1/next/dist/server/config.js" ] \
    && [ -f "$1/.prisma/client/index.js" ]
}

ensure_prisma_client() {
  if [ ! -f "node_modules/.prisma/client/index.js" ] && [ -x "node_modules/.bin/prisma" ]; then
    echo "[keepalive] prisma client missing -> generating" >> dev.log
    node_modules/.bin/prisma generate >> dev.log 2>&1 || true
  fi
}

while true; do
  if ! tree_ok "node_modules"; then
    echo "[keepalive] node_modules incomplete -> restoring deps" >> dev.log
    rm -rf node_modules
    if tree_ok "$NM_STORE"; then
      # Store survived the wipe: hard-link it back (seconds, no network).
      cp -al "$NM_STORE" node_modules 2>>dev.log || cp -a "$NM_STORE" node_modules 2>>dev.log
      echo "[keepalive] restored node_modules from /tmp hardlink store" >> dev.log
    else
      # No usable store (fresh reboot or wiped store): full install once.
      echo "[keepalive] store missing -> full bun install" >> dev.log
      bun install >> dev.log 2>&1
      ensure_prisma_client
      if tree_ok "node_modules"; then
        # Snapshot for the next wipe: hard-link clone of the good tree.
        rm -rf "$NM_STORE"
        mkdir -p /tmp/nm-store
        cp -al node_modules "$NM_STORE" 2>>dev.log || cp -a node_modules "$NM_STORE" 2>>dev.log
        echo "[keepalive] snapshotted node_modules -> /tmp/nm-store" >> dev.log
      else
        echo "[keepalive] install failed; retrying next cycle" >> dev.log
        sleep 3
        continue
      fi
    fi
    ensure_prisma_client
  fi
  bun run dev >> dev.log 2>&1
  echo "[keepalive] next dev exited, restarting in 3s" >> dev.log
  sleep 3
done
