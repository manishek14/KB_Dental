#!/usr/bin/env bash
# Gateway router keepalive loop (port 8181).
cd /home/z/my-project/mini-services/gateway-router || exit 1
while true; do
  bun run start >> /tmp/gateway-router.log 2>&1
  echo "[keepalive] gateway-router exited, restarting in 2s" >> /tmp/gateway-router.log
  sleep 2
done
