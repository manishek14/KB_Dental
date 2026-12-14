#!/usr/bin/env bash
# ZCode Sites start.sh — Banafsheh Dental (Next.js standalone + Orchard Core).
# Next.js in the FOREGROUND on 0.0.0.0:3000 (the platform supervises this PID);
# Orchard Core in the background on 127.0.0.1:3005. No install/build/download
# at runtime.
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
# The instance has 1 GB shared by Node AND the .NET backend; cap each side.
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=384}"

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

# ---------------------------------------------------------------------------
# Orchard Core backend (2026-12-14): a single-file self-contained publish is
# shipped INSIDE the package (see build-stage.sh) and bound to the loopback.
# The Next frontend calls it server-to-server; all public clinic traffic
# flows through Next API routes, so the backend needs no public exposure and
# the deployment no longer depends on a sandbox URL that dies on recycle
# (previously ORCHARD_BASE_URL pointed at k133pa3kb6x1-d.space-z.ai, which
# went edge-500 after a sandbox recycle and silently broke every clinic call).
ORCHARD_DIR="$PWD/orchard"
export ORCHARD_BASE_URL="${ORCHARD_BASE_URL:-http://127.0.0.1:3005/orchard}"
# Bound every Orchard upstream call (see src/lib/api/orchard-server.ts) tighter
# than the 10s code default: during the 90s cloud warmup window every server
# render must fail FAST when the backend is unreachable, or pages hang instead
# of degrading gracefully.
export ORCHARD_FETCH_TIMEOUT_MS="${ORCHARD_FETCH_TIMEOUT_MS:-4000}"
export ASPNETCORE_URLS="http://127.0.0.1:3005"
export ASPNETCORE_ENVIRONMENT="${ASPNETCORE_ENVIRONMENT:-Production}"
# Public demo deployment: seed the SAME demo clinic content (services,
# doctors, schedules) the sandbox uses. This is the app's own supported
# switch (Banafsheh.Shared/DemoSeedGuard.cs): "can be forced on/off with the
# environment variable Banafsheh__Seeding__DemoData, which takes precedence
# over the environment check in every environment". Without it a fresh
# Production site stays intentionally empty and the booking flow is unusable.
export Banafsheh__Seeding__DemoData="${Banafsheh__Seeding__DemoData:-true}"
# Deployment diagnostic (src/app/api/diag/orchard/route.ts): the route exists
# but stays DISABLED (404) unless ORCHARD_DIAG=1 — flip this to 1 only while
# debugging a deployment; it exposes the backend log tail publicly (no
# credentials are ever logged).
# Workstation GC + hard heap cap: 1 GB instance shared with Node above.
export DOTNET_gcServer=0
export DOTNET_GCHeapHardLimit=0x18000000 # 384 MiB

# Orchard writes App_Data (SQLite DB, tenants.json) under its content root.
# /app is read-only in the cloud, so the runtime content root is staged into
# $DATA_DIR once (a few MB: appsettings + wwwroot + Localization + Recipes;
# the ~126 MB single-file executable stays where it is).
ORCHARD_CONTENT="$DATA_DIR/orchard-content"
if [ ! -f "$ORCHARD_CONTENT/appsettings.json" ]; then
  mkdir -p "$ORCHARD_CONTENT"
  cp "$ORCHARD_DIR/appsettings.json" "$ORCHARD_CONTENT/" 2>/dev/null || true
  [ -d "$ORCHARD_DIR/wwwroot" ] && cp -rL "$ORCHARD_DIR/wwwroot" "$ORCHARD_CONTENT/" 2>/dev/null || true
  [ -d "$ORCHARD_DIR/Localization" ] && cp -rL "$ORCHARD_DIR/Localization" "$ORCHARD_CONTENT/" 2>/dev/null || true
  # The setup recipe ships in orchard-recipe/ (NOT in the orchard base dir —
  # see build-stage.sh): it must exist at exactly ONE runtime location.
  [ -d "$PWD/orchard-recipe" ] && cp -rL "$PWD/orchard-recipe" "$ORCHARD_CONTENT/" 2>/dev/null || true
  echo "[start] orchard content root staged into \$DATA_DIR/orchard-content"
fi
mkdir -p "$ORCHARD_CONTENT/App_Data" 2>/dev/null

# AutoSetup needs an admin password on first boot (empty App_Data). Generate a
# policy-compliant one per boot and store it in $DATA_DIR for the site owner;
# it is deliberately NOT echoed to logs. Set the OrchardCore__...__AdminPassword
# env on the platform dashboard to pin a known value instead.
if [ -z "${OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword:-}" ]; then
  OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword="$(node -e '
const c=require("crypto");
const U="ABCDEFGHJKLMNPQRSTUVWXYZ",L="abcdefghijkmnpqrstuvwxyz",D="23456789",S="!@#$%^&*";
let p=U[c.randomInt(U.length)]+L[c.randomInt(L.length)]+D[c.randomInt(D.length)]+S[c.randomInt(S.length)];
const A=U+L+D+S; for(let i=0;i<16;i++) p+=A[c.randomInt(A.length)];
process.stdout.write(p.split("").sort(()=>c.randomInt(3)-1).join(""));
')"
  export OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword
  printf '%s' "$OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword" \
    > "$DATA_DIR/orchard-admin-password.txt" 2>/dev/null \
    && chmod 600 "$DATA_DIR/orchard-admin-password.txt" 2>/dev/null
  echo "[start] orchard admin password generated -> \$DATA_DIR/orchard-admin-password.txt (not logged)"
fi

ORCHARD_LOG="$DATA_DIR/orchard.log"

# prepare_orchard_runtime <dir>: reassemble the single-file executable from
# its 20 MB package parts and stage every native library it needs at runtime.
# Native library facts (all observed live during the 2026-12-14 deployment):
# - .NET dlopens libe_sqlite3.so from the EXECUTABLE's directory (DllNotFound
#   'e_sqlite3' when missing there);
# - ICU ships as libicui18n.so (unversioned — .NET's exact-name probe), while
#   libicuuc.so.76 / libicudata.so.76 keep their VERSIONED names because the
#   loader resolves DT_NEEDED by exact name and cannot use aliases;
# - /app is read-only and some cloud mounts deny EXEC on $DATA_DIR, so the
#   fallback target is /tmp (memory-backed but exec-able).
prepare_orchard_runtime() {
  local T="$1"
  mkdir -p "$T/icu"
  if [ ! -x "$T/Banafsheh.Web" ]; then
    cat "$ORCHARD_DIR"/Banafsheh.Web.part-* > "$T/Banafsheh.Web" \
      && chmod +x "$T/Banafsheh.Web" \
      || echo "[start] WARN: orchard reassembly failed — clinic features will degrade"
  fi
  [ -f "$ORCHARD_DIR/libe_sqlite3.so" ] && cp "$ORCHARD_DIR/libe_sqlite3.so" "$T/" 2>/dev/null
  local lib
  for lib in libicudata libicui18n libicuuc; do
    # split parts first (libicudata ~31 MB ships as 20 MB parts)
    if ls "$ORCHARD_DIR/icu/${lib}.so"*part-* >/dev/null 2>&1; then
      cat "$ORCHARD_DIR/icu/${lib}.so"*part-* > "$T/icu/${lib}.so.72"
    fi
  done
  # copy every whole ICU file (.72 names: .NET probe + DT_NEEDED chain)
  # individually — never as one multi-source cp (a missing source fails the
  # whole command)
  for f in "$ORCHARD_DIR/icu/"*.so.7[0-9]; do
    [ -f "$f" ] && cp "$f" "$T/icu/" 2>/dev/null || true
  done
}

launch_orchard() {
  (
    export LD_LIBRARY_PATH="$1/icu:${LD_LIBRARY_PATH:-}"
    exec "$1/Banafsheh.Web" --contentRoot "$ORCHARD_CONTENT"
  ) >> "$ORCHARD_LOG" 2>&1 &
}

echo "[start] preparing Orchard runtime (reassemble exe + sqlite/icu natives)"
prepare_orchard_runtime "$DATA_DIR/orchard-runtime"
: > "$ORCHARD_LOG"
echo "[start] launching Orchard Core backend on 127.0.0.1:3005"
launch_orchard "$DATA_DIR/orchard-runtime"

# Exec/loader failure probe: if the backend is not serving after 25 s AND the
# log shows a spawn or loader failure (noexec mount, missing ICU, ...), retry
# ONCE from /tmp (exec-able). If ICU STILL fails there, a third attempt runs
# with DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1 — degraded formatting/timezone
# data, but the site stays alive (last resort). A slow first-boot provisioning
# is NOT a failure signal — that log path shows "AutoSetup is initializing".
(
  sleep 25
  curl -sf "http://127.0.0.1:3005/orchard/api/clinic/services" >/dev/null 2>&1 && exit 0
  if grep -qiE 'permission denied|cannot execute|Exec format|Process terminated|FailFast|DllNotFoundException|Couldn.t find a valid ICU' "$ORCHARD_LOG" 2>/dev/null; then
    echo "[start] orchard failed from \$DATA_DIR — retrying from /tmp" >> "$ORCHARD_LOG"
    prepare_orchard_runtime /tmp/orchard-runtime
    launch_orchard /tmp/orchard-runtime
    sleep 20
    curl -sf "http://127.0.0.1:3005/orchard/api/clinic/services" >/dev/null 2>&1 && exit 0
    if grep -qiE 'valid ICU|FailFast|Process terminated' "$ORCHARD_LOG" 2>/dev/null; then
      echo "[start] ICU still unavailable — launching with invariant globalization (degraded)" >> "$ORCHARD_LOG"
      (
        export DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
        exec /tmp/orchard-runtime/Banafsheh.Web --contentRoot "$ORCHARD_CONTENT"
      ) >> "$ORCHARD_LOG" 2>&1 &
    fi
  fi
) &
# Warm the backend in the background: the first request triggers AutoSetup on
# a fresh App_Data, so the first user-facing clinic call does not pay the
# provisioning cost.
(
  sleep 2
  curl -sf "http://127.0.0.1:3005/orchard/" >/dev/null 2>&1 || true
  sleep 5
  curl -sf "http://127.0.0.1:3005/orchard/api/clinic/services" >/dev/null 2>&1 || true
) &

# Bootstrap the empty SQLite schema (idempotent; skips existing databases).
node db/boot-db.mjs || echo "[start] WARN: db bootstrap failed (continuing)"

# Next.js standalone server (bundles its own trimmed node_modules).
exec node server.js
