#!/usr/bin/env bash
# Orchard Core backend keepalive loop (port 3005).
cd /home/z/my-project/backend || exit 1
while true; do
  ./run-dev.sh >> /tmp/orchard-run.log 2>&1
  echo "[keepalive] orchard exited, restarting in 3s" >> /tmp/orchard-run.log
  sleep 3
done
