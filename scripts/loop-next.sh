#!/usr/bin/env bash
# Next.js dev server keepalive loop (port 3000).
# The heap is capped: the pod has 4 GB and the OOM killer has already reaped
# an uncapped next-server (1.3 GB RSS).
#
# Self-healing: node_modules occasionally disappears (platform-side cleanup
# between publish attempts). Without this guard the loop would spin forever
# on "next: command not found" and the preview would stay dead until an
# operator manually ran bun install. Instead: reinstall and keep going.
cd /home/z/my-project || exit 1
export NODE_OPTIONS="--max-old-space-size=1024"
while true; do
  if [ ! -x "node_modules/.bin/next" ]; then
    echo "[keepalive] node_modules/.bin/next missing -> running pnpm install" >> dev.log
    pnpm install >> dev.log 2>&1
  fi
  pnpm run dev >> dev.log 2>&1
  echo "[keepalive] next dev exited, restarting in 3s" >> dev.log
  sleep 3
done
