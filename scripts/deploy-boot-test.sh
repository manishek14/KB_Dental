#!/bin/bash
# Simulate the deploy host: extract the exact deployment package and boot it.
# Ports are shifted to avoid conflicts with the running sandbox services:
#   Next: 3210 (instead of 3000)   Orchard: 3211 (instead of 3005)
#   Caddy: 8182 (instead of 81)
set -u
R=/tmp/deploy-test
rm -rf "$R" && mkdir -p "$R"
echo "[test] extracting package..."
tar xzf /tmp/pkg-test.tar.gz -C "$R" || { echo "[test] EXTRACT FAILED"; exit 1; }
echo "[test] extracted. patching test ports..."

cd "$R" || exit 1
# Patch caddy listen port and orchard upstream port inside the TEST copy only
sed -i 's/^:81 {/:8182 {/' Caddyfile
sed -i 's|reverse_proxy localhost:3005|reverse_proxy localhost:3211|g' Caddyfile
sed -i 's|ASPNETCORE_URLS="http://127.0.0.1:3005"|ASPNETCORE_URLS="http://127.0.0.1:3211"|' start.sh
sed -i "s|fetch('http://127.0.0.1:3005/orchard/')|fetch('http://127.0.0.1:3211/orchard/')|" start.sh
grep -n "8182\|3211" Caddyfile start.sh | head -5

export PORT=3210
export DATABASE_URL="file:$R/db/custom.db"

echo "[test] booting start.sh (caddy foreground)... "
sh start.sh > "$R/boot.log" 2>&1 &
BOOTPID=$!

probe() {
  # $1=url  $2=label  $3=timeout
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$3" "$1" 2>/dev/null)
  echo "[test] $2 -> $code"
}

sleep 8
probe "http://127.0.0.1:3210/fa" "Next direct /fa (t+8s)" 20
probe "http://127.0.0.1:8182/fa" "Caddy -> Next /fa (t+9s)" 20
sleep 12
probe "http://127.0.0.1:3211/orchard/" "Orchard direct /orchard/ (t+21s)" 60
probe "http://127.0.0.1:8182/orchard/api/clinic/services" "Caddy -> Orchard services api" 60
probe "http://127.0.0.1:8182/" "Caddy root" 20

echo "[test] orchard.log tail:"
tail -12 "$R/orchard.log" 2>/dev/null
echo "[test] boot.log tail:"
tail -20 "$R/boot.log"

echo "[test] killing test tree..."
kill -TERM "$BOOTPID" 2>/dev/null
sleep 2
# SAFETY: never pkill by process name here — the LIVE Orchard process in the
# sandbox also matches "Banafsheh.Web" (pkill would kill the real :3005
# backend). The boot tree dies via BOOTPID's cleanup trap (orchard.pid), and
# any leftover is scoped to the /tmp/deploy-test path only.
if [ -f "$R/orchard.pid" ]; then kill -TERM "$(cat "$R/orchard.pid")" 2>/dev/null; fi
pkill -TERM -f "/tmp/deploy-test" 2>/dev/null
sleep 1
pkill -KILL -f "/tmp/deploy-test" 2>/dev/null
echo "[test] done"
