#!/bin/bash
# Extended boot test: probe the Orchard API late (t+75s) to prove the
# self-contained apphost launch + AutoSetup completes on a fresh package.
set -u
R=/tmp/deploy-test
rm -rf "$R" && mkdir -p "$R"
echo "[test] extracting package..."
tar xzf /tmp/pkg-test.tar.gz -C "$R" || { echo "[test] EXTRACT FAILED"; exit 1; }
cd "$R" || exit 1
sed -i 's/^:81 {/:8182 {/' Caddyfile
sed -i 's|reverse_proxy localhost:3005|reverse_proxy localhost:3211|g' Caddyfile
sed -i 's|ASPNETCORE_URLS="http://127.0.0.1:3005"|ASPNETCORE_URLS="http://127.0.0.1:3211"|' start.sh
sed -i "s|fetch('http://127.0.0.1:3005/orchard/')|fetch('http://127.0.0.1:3211/orchard/')|" start.sh

export PORT=3210
export DATABASE_URL="file:$R/db/custom.db"
export Banafsheh__Jwt__SigningKey="$(openssl rand -hex 64)"
# AutoSetup requires an admin password; the deploy platform always supplies it
# via OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword.
export OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword="$(openssl rand -base64 18)Test1!"

sh start.sh > "$R/boot.log" 2>&1 &
BOOTPID=$!

probe() {
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$3" "$1" 2>/dev/null)
  echo "[test] $2 -> $code"
}

sleep 10
probe "http://127.0.0.1:3210/fa" "Next direct /fa (t+10s)" 20
probe "http://127.0.0.1:8182/fa" "Caddy -> Next /fa (t+11s)" 20
sleep 35
probe "http://127.0.0.1:3211/orchard/" "Orchard root (t+46s)" 30
sleep 30
probe "http://127.0.0.1:3211/orchard/" "Orchard root (t+77s)" 30
probe "http://127.0.0.1:3211/orchard/api/clinic/services" "Orchard services API (t+78s)" 30
probe "http://127.0.0.1:8182/orchard/api/clinic/services" "Caddy -> services API (t+79s)" 30
probe "http://127.0.0.1:8182/orchard/api/clinic/doctors" "Caddy -> doctors API (t+80s)" 30
probe "http://127.0.0.1:8182/" "Caddy root" 20

echo "[test] orchard.log tail:"
tail -6 "$R/orchard.log" 2>/dev/null
echo "[test] killing test tree..."
kill -TERM "$BOOTPID" 2>/dev/null
sleep 2
if [ -f "$R/orchard.pid" ]; then kill -TERM "$(cat "$R/orchard.pid")" 2>/dev/null; fi
pkill -TERM -f "/tmp/deploy-test" 2>/dev/null
sleep 1
pkill -KILL -f "/tmp/deploy-test" 2>/dev/null
echo "[test] done"
