#!/usr/bin/env bash
# Next.js dev server keepalive loop (port 3000).
# The heap is capped: the pod has 4 GB and the OOM killer has already reaped
# an uncapped next-server (1.3 GB RSS).
#
# Self-healing: node_modules occasionally disappears (platform-side cleanup
# between publish attempts). Without this guard the loop would spin forever
# on "next: command not found" and the preview would stay dead until an
# operator manually ran bun install. Instead: reinstall and keep going.
#
# bun (NOT pnpm) drives the loop: bun lives at /usr/local/bin/bun and survives
# sandbox reboots, while pnpm only lived in a tmpfs home path and vanished on
# the 2026-12-12 reboot, leaving this loop spinning on "pnpm: command not
# found". bun resolves the same package.json scripts against the existing
# pnpm-layout node_modules without touching it.
# Project root = parent of scripts/ (the worktree path /home/z/kb-build no
# longer exists after the sandbox reset — resolve relative to this script).
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT" || exit 1
export NODE_OPTIONS="--max-old-space-size=1024"
export PATH="$HOME/.local/bin:$HOME/.bun/bin:/usr/local/bin:$PATH"
while true; do
  # Deep check: the sweeper can race an install and leave .bin/next present
  # while core files are missing (observed: MODULE_NOT_FOUND from
  # next/dist/server/config.js). Verify both before trusting the tree.
  if [ ! -x "node_modules/.bin/next" ] || [ ! -f "node_modules/next/dist/server/config.js" ]; then
    echo "[keepalive] node_modules incomplete -> reinstalling deps" >> dev.log
    rm -rf node_modules
    if command -v pnpm >/dev/null 2>&1; then
      pnpm install --frozen-lockfile >> dev.log 2>&1
    else
      # pnpm is gone (reboot wiped the tmpfs home path): bun resolves the
      # same package.json scripts and survives at /usr/local/bin/bun.
      bun install >> dev.log 2>&1
    fi
  fi
  bun run dev >> dev.log 2>&1
  echo "[keepalive] next dev exited, restarting in 3s" >> dev.log
  sleep 3
done
