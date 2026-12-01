#!/usr/bin/env bash
# Next.js dev server keepalive loop (port 3000).
# The heap is capped: the pod has 4 GB and the OOM killer has already reaped
# an uncapped next-server (1.3 GB RSS).
cd /home/z/my-project || exit 1
export NODE_OPTIONS="--max-old-space-size=1024"
while true; do
  bun run dev >> dev.log 2>&1
  echo "[keepalive] next dev exited, restarting in 3s" >> dev.log
  sleep 3
done
