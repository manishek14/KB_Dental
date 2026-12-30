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
# Node lowered 384->256 MiB (2026-12-15): Next standalone SSR for this site
# stays far below that, and the headroom goes to the Orchard first-boot JIT
# spike instead of a cloud OOM kill (relaunch handled by supervisor.mjs).
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=256}"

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
# JWT signing key (Banafsheh.Identity — TokenService/OtpService). PRODUCTION
# refuses the public development key (BanafshehJwtOptions throws) and every
# auth API call 500s into SAFE MODE without it — root cause of the 2026-12-15
# "backend not working" report (v44 misattributed it to SMS credentials).
# Provisioning (same trust model as the Orchard admin password): dashboard
# env wins; otherwise a 64-byte random key is generated ONCE per instance,
# persisted instance-locally and NEVER logged/packaged/committed.
if [ -z "${Banafsheh__Jwt__SigningKey:-}" ]; then
  if [ -f "$DATA_DIR/jwt-signing-key.txt" ]; then
    Banafsheh__Jwt__SigningKey="$(cat "$DATA_DIR/jwt-signing-key.txt" 2>/dev/null || true)"
    [ -n "$Banafsheh__Jwt__SigningKey" ] \
      && echo "[start] jwt signing key loaded from \$DATA_DIR (never logged)"
  fi
  if [ -z "${Banafsheh__Jwt__SigningKey:-}" ]; then
    Banafsheh__Jwt__SigningKey="$(node -e 'console.log(require("crypto").randomBytes(64).toString("hex"))')"
    printf '%s' "$Banafsheh__Jwt__SigningKey" > "$DATA_DIR/jwt-signing-key.txt" 2>/dev/null \
      && chmod 600 "$DATA_DIR/jwt-signing-key.txt" 2>/dev/null
    echo "[start] jwt signing key generated -> \$DATA_DIR/jwt-signing-key.txt (never logged)"
  fi
  export Banafsheh__Jwt__SigningKey
fi

# ---------------------------------------------------------------------------
# Review-token secret (owner round §4 — tokenized review links for the SMS
# discharge message). Same trust model as the JWT signing key above: the
# dashboard env wins; otherwise a 64-byte random secret is generated ONCE
# per instance, persisted instance-locally (600 perms) and NEVER logged,
# packaged or committed. Rotating it invalidates every outstanding review
# link (fail-safe: links simply stop verifying).
# Consumed by src/lib/review-token.ts (signReviewToken/verifyReviewToken).
if [ -z "${REVIEW_TOKEN_SECRET:-}" ]; then
  if [ -f "$DATA_DIR/review-token-secret.txt" ]; then
    REVIEW_TOKEN_SECRET="$(cat "$DATA_DIR/review-token-secret.txt" 2>/dev/null || true)"
    [ -n "$REVIEW_TOKEN_SECRET" ] \
      && echo "[start] review-token secret loaded from \$DATA_DIR (never logged)"
  fi
  if [ -z "${REVIEW_TOKEN_SECRET:-}" ]; then
    REVIEW_TOKEN_SECRET="$(node -e 'console.log(require("crypto").randomBytes(64).toString("hex"))')"
    printf '%s' "$REVIEW_TOKEN_SECRET" > "$DATA_DIR/review-token-secret.txt" 2>/dev/null \
      && chmod 600 "$DATA_DIR/review-token-secret.txt" 2>/dev/null
    echo "[start] review-token secret generated -> \$DATA_DIR/review-token-secret.txt (never logged)"
  fi
  export REVIEW_TOKEN_SECRET
fi

# ---------------------------------------------------------------------------
# SMS provider credentials (Banafsheh.Identity OTP delivery). The site owner
# may provide them either as dashboard env vars (win) or as an optional
# instance-local file named sms.env placed at the stage root OUTSIDE git by
# the deployment operator (never committed, never logged; build-stage copies
# it only when it exists). Format: KEY=VALUE lines, e.g.
#   Banafsheh__Sms__Provider=SmsIr
#   Banafsheh__Sms__ApiKey=<sms.ir x-api-key>
#   Banafsheh__Sms__TemplateId=<approved OTP template id>
# Without any of these the SMS sender fails loudly (OTP returns a real
# error) by design — OTP delivery is never simulated.
if [ -f "$PWD/sms.env" ]; then
  # shellcheck disable=SC1091
  . "$PWD/sms.env"
  for _sms_var in Banafsheh__Sms__Provider Banafsheh__Sms__ApiKey \
                  Banafsheh__Sms__TemplateId Banafsheh__Sms__CodeParameterName \
                  Banafsheh__Seeding__AdminPassword \
                  Banafsheh__Seeding__BaharehPassword \
                  Banafsheh__Seeding__BanafshehPassword \
                  Banafsheh__Seeding__TestAccounts \
                  OPENROUTER_API_KEY \
                  NESHAN_API_KEY \
                  OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword \
                  ORCHARD_ADMIN_PASSWORD \
                  ORCHARD_ADMIN_IDENTIFIER \
                  ORCHARD_DIAG \
                  SMTP_HOST \
                  SMTP_PORT \
                  SMTP_USER \
                  SMTP_PASS \
                  SMTP_FROM \
                  SMSIR_SEND_LINE; do
    [ -n "${!_sms_var:-}" ] && export "$_sms_var"
  done
  unset _sms_var
  echo "[start] sms provider credentials loaded from sms.env (values never logged)"
fi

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
# $DATA_DIR once. DISK BUDGET (2026-12-15, root cause of the silent backend
# deaths): the instance disk is 512 MB SHARED by the unpacked package
# (~334 MB) and $DATA_DIR. Staging wwwroot + Localization (~40 MB) PLUS
# reassembling the 126 MB exe + 35 MB ICU into $DATA_DIR pushed the total to
# ~539 MB > 512 MB — every later write failed with ENOSPC (SQLite App_Data
# creation crashed Orchard before it could log; even the supervisor's log
# appends failed silently). The content root therefore stages ONLY
# appsettings + the setup recipe, and the reassembled runtime goes to /tmp
# (memory-backed tmpfs — costs RAM, zero disk; exec-able per the
# 2026-12-14 deployment observations). wwwroot/Localization stay in the
# package and are skipped: the public clinic APIs do not serve static
# Orchard admin assets, and missing satellites degrade strings to invariant
# English instead of breaking module loading.
ORCHARD_CONTENT="$DATA_DIR/orchard-content"
if [ ! -f "$ORCHARD_CONTENT/appsettings.json" ]; then
  mkdir -p "$ORCHARD_CONTENT"
  cp "$ORCHARD_DIR/appsettings.json" "$ORCHARD_CONTENT/" 2>/dev/null || true
  # The setup recipe ships in orchard-recipe/ (NOT in the orchard base dir —
  # see build-stage.sh): it must exist at exactly ONE runtime location.
  [ -d "$PWD/orchard-recipe" ] && cp -rL "$PWD/orchard-recipe" "$ORCHARD_CONTENT/" 2>/dev/null || true
  echo "[start] orchard content root staged into \$DATA_DIR/orchard-content (appsettings + recipe only)"
fi
mkdir -p "$ORCHARD_CONTENT/App_Data" 2>/dev/null

# ONE-TIME consistent provisioning reset (2026-12-15). Deployments before
# this fix regenerated the admin-password file on EVERY boot, so on
# instances created earlier the file no longer matches the password the
# Orchard database actually stores (AutoSetup consumes it only while
# creating the site). Production OTP registration was impossible before
# this fix (the SMS sender fails loudly without credentials), so no real
# user data can exist in that DB — only setup-recipe-seeded clinic content,
# which the recipe recreates identically on the fresh provisioning. The
# marker file guarantees this block can never run twice.
if [ ! -f "$DATA_DIR/.provision-reset-v2" ]; then
  rm -rf "$ORCHARD_CONTENT/App_Data" "$DATA_DIR/orchard-admin-password.txt"
  touch "$DATA_DIR/.provision-reset-v2"
  echo "[start] one-time provisioning reset applied (stale admin password pair; recipe re-seeds content)"
fi

# ONE-TIME provisioning reset v4 (2026-12-21, owner-directed e2e-account fix).
# Observed on the live instance after redeploying with the seeded test
# credentials: $DATA_DIR persisted an App_Data/Sites/Default/OrchardCore.db
# WITH schema while the tenant shell state was unconfigured, so AutoSetup
# retried setup on every boot and failed with "The provided database, table
# prefix and schema are already in use." — the site could never provision and
# every /api/auth route 404ed. The instance cannot hold user data (OTP
# registration fails loudly without SMS credentials and test-account seeding
# had been skipped without the env gate), so wiping App_Data loses nothing:
# AutoSetup provisions cleanly with the pinned admin password and the recipe
# re-seeds clinic content; IdentitySeeder then provisions the e2e accounts.
if [ ! -f "$DATA_DIR/.provision-reset-v4" ]; then
  rm -rf "$ORCHARD_CONTENT/App_Data" "$DATA_DIR/orchard-admin-password.txt"
  touch "$DATA_DIR/.provision-reset-v4"
  echo "[start] one-time provisioning reset v4 applied (stale schema/shell pair; recipe re-seeds content)"
fi

# AutoSetup needs an admin password on first boot (empty App_Data). Generate a
# policy-compliant one and store it in $DATA_DIR for the site owner; it is
# deliberately NOT echoed to logs. Set the OrchardCore__...__AdminPassword env
# on the platform dashboard to pin a known value instead.
#
# CONSISTENCY FIX (2026-12-15): the generation is gated on the password file
# NOT existing yet. Previously a fresh random password was written on EVERY
# boot, so after the first boot the file no longer matched the password the
# database actually stores (AutoSetup only consumes it while creating the
# site). Gating keeps file and DB in lockstep for the whole life of the
# instance; if $DATA_DIR is wiped (fresh instance), both the DB and the file
# disappear together and a new pair is generated atomically.
if [ -z "${OrchardCore__OrchardCore_AutoSetup__Tenants__0__AdminPassword:-}" ] \
   && [ ! -f "$DATA_DIR/orchard-admin-password.txt" ]; then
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

# Wire the Orchard service account for the Next.js process. The panel/admin
# API proxy routes (src/lib/orchard.ts) read ORCHARD_ADMIN_IDENTIFIER /
# ORCHARD_ADMIN_PASSWORD from the environment with NO fallback — without
# these every admin-backed panel flow failed in the cloud while working in
# the sandbox. The password is read back from the instance-local $DATA_DIR
# file generated above: the secret never leaves the instance and is never
# packaged, committed or logged. Dashboard-provided env always wins.
export ORCHARD_ADMIN_IDENTIFIER="${ORCHARD_ADMIN_IDENTIFIER:-test@admin.com}"
# OWNER SEEDING CONTRACT (2026-12-22, identifier part): Banafsheh.Identity's
# login resolves the identifier by EMAIL or PHONE — a bare USERNAME ("admin")
# answers 401 AUTH_INVALID_CREDENTIALS (observed live: POST /api/auth/login
# with "admin"+seeded password 401s while test@admin.com+same password 200s).
# IdentitySeeder provisions the CMS admin as AdminUserName="admin" with
# AdminEmail="test@admin.com", so the service account logs in with THAT
# email. Dashboard env still wins.
# PASSWORD part of the same contract: IdentitySeeder rewrites the CMS "admin"
# password hash on EVERY boot to match Banafsheh__Seeding__AdminPassword when
# provided (CheckPassword -> rehash, idempotent). The service account MUST
# therefore use that same value, or every staff call (admin proxies, review
# eligibility) 401s after the first activation with an owner-provided
# password — observed live: the random $DATA_DIR file password no longer
# matched the seeded hash and every Orchard admin proxy degraded to
# "backend unreachable". The seeding env (sms.env allow-list, loaded above)
# wins; the legacy file stays the fallback for instances without an
# owner-provided password. The value itself is never logged.
if [ -z "${ORCHARD_ADMIN_PASSWORD:-}" ] \
   && [ -n "${Banafsheh__Seeding__AdminPassword:-}" ]; then
  export ORCHARD_ADMIN_PASSWORD="$Banafsheh__Seeding__AdminPassword"
  echo "[start] orchard service account wired to the owner seeding password (never logged)"
fi
if [ -z "${ORCHARD_ADMIN_PASSWORD:-}" ] && [ -f "$DATA_DIR/orchard-admin-password.txt" ]; then
  _admin_pw="$(cat "$DATA_DIR/orchard-admin-password.txt" 2>/dev/null || true)"
  if [ -n "$_admin_pw" ]; then
    export ORCHARD_ADMIN_PASSWORD="$_admin_pw"
    echo "[start] orchard service account wired for Next (password from \$DATA_DIR, never logged)"
  fi
  unset _admin_pw
fi

# ---------------------------------------------------------------------------
# SMS provider (Banafsheh.Identity OTP delivery — SmsIrSmsSender). The API
# key is an external secret owned by the site: it reaches the container as
# dashboard-provided environment variables (inherited) or via the optional
# sms.env file loaded above. Without them the SMS sender fails loudly (OTP
# returns a real error) by design — OTP delivery is never simulated.
# ---------------------------------------------------------------------------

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
  # 2026-12-29 hardening: the runtime is reassembled VERSION-AWARE and
  # SIZE-VERIFIED. Previously a stale /tmp/orchard-runtime from a previous
  # function version survived (exe kept via the [ ! -x ] guard) while a
  # truncated whole-file ICU copy produced 0-byte libicui18n/libicuuc —
  # .NET FailFasts at host init ("Couldn't find a valid ICU package") and
  # every clinic route 500s with an EMPTY orchard.log. Now: the exe is
  # reassembled whenever its size diverges from the packaged parts, every
  # ICU library is reassembled from parts on EVERY boot, and each result is
  # size-checked with the packaged source listing logged on failure.
  local exe_parts_bytes
  exe_parts_bytes=$(cat "$ORCHARD_DIR"/Banafsheh.Web.part-* 2>/dev/null | wc -c)
  local exe_current_bytes=0
  [ -f "$T/Banafsheh.Web" ] && exe_current_bytes=$(wc -c < "$T/Banafsheh.Web")
  if [ ! -x "$T/Banafsheh.Web" ] || [ "$exe_parts_bytes" != "$exe_current_bytes" ]; then
    if cat "$ORCHARD_DIR"/Banafsheh.Web.part-* > "$T/Banafsheh.Web" \
      && chmod +x "$T/Banafsheh.Web"; then
      echo "[start] orchard exe reassembled ($exe_parts_bytes bytes)"
    else
      echo "[start] WARN: orchard reassembly failed — clinic features will degrade"
    fi
  else
    echo "[start] orchard exe matches packaged parts ($exe_current_bytes bytes) — reusing"
  fi
  [ -f "$ORCHARD_DIR/libe_sqlite3.so" ] && cp "$ORCHARD_DIR/libe_sqlite3.so" "$T/" 2>/dev/null

  # ICU: every library ships as 20 MB parts (uniform since 2026-12-29);
  # reassemble into $ORCHARD_ICU_DIR (disk-backed $DATA_DIR; tmpfs fallback)
  # on every boot and verify. Legacy whole-file packages still copy through
  # the fallback loop below.
  local ICU_T="$ORCHARD_ICU_DIR"
  mkdir -p "$ICU_T" 2>/dev/null
  local lib
  for lib in libicudata libicui18n libicuuc; do
    if ls "$ORCHARD_DIR/icu/${lib}.so"*part-* >/dev/null 2>&1; then
      cat "$ORCHARD_DIR/icu/${lib}.so"*part-* > "$ICU_T/${lib}.so.72" \
        || echo "[start] WARN: ICU reassembly of ${lib} failed ($(du -sh "$ICU_T" 2>/dev/null | cut -f1) used)"
    fi
  done
  for f in "$ORCHARD_DIR/icu/"*.so.7[0-9]; do
    [ -f "$f" ] && cp "$f" "$ICU_T/" 2>/dev/null || true
  done
  # Size verification: .NET needs REAL ICU — a 0-byte lib means the FailFast
  # boot death seen on 2026-12-29. Log the packaged listing so the diag
  # route can tell a truncated package from a reassembly bug.
  local bad_icu=""
  for f in "$ICU_T/"libicu*.so.72; do
    [ -f "$f" ] || continue
    if [ "$(wc -c < "$f")" -lt 1000000 ]; then
      bad_icu="$bad_icu $(basename "$f")($(wc -c < "$f")b)"
    fi
  done
  if [ -n "$bad_icu" ]; then
    echo "[start] FATAL-WARN: undersized ICU libs in $ICU_T:$bad_icu — .NET will fail to boot"
    echo "[start] packaged ICU sources:"
    ls -la "$ORCHARD_DIR/icu/" 2>/dev/null || echo "(no packaged icu dir)"
    echo "[start] ICU target space:"
    df -h "$ICU_T" 2>/dev/null | tail -2
  else
    echo "[start] icu verified in $ICU_T: $(ls -la "$ICU_T/" | grep -oE 'libicu[a-z]*\.so\.72' | tr '\n' ' ')"
  fi
}

echo "[start] preparing Orchard runtime (exe -> /tmp tmpfs, ICU -> \$DATA_DIR disk)"
# Truncate FIRST and mirror the runtime-preparation diagnostics into
# orchard.log: the /api/diag/orchard route reads THIS file, and the
# 2026-12-29 incident left it empty (fail-fast death wrote nothing) — now
# the ICU verification result is always in the log tail.
: > "$ORCHARD_LOG"
# 2026-12-29 root cause (proven by boot log): the instance /tmp tmpfs holds
# only ~155 MB. Reassembling the 126 MB single-file exe AND the 37 MB ICU
# libraries there exceeded it — `cat: ...: No space left on device` left
# 0-byte libicui18n/libicuuc behind and .NET FailFasted at host init
# ("Couldn't find a valid ICU package"): every clinic route 500ed while the
# site itself stayed healthy. The previous deployment booted only because
# its exe was ~4 MB smaller. Fix: the exe stays in /tmp (mounts deny EXEC on
# $DATA_DIR), but the ICU libraries — which only need to be dlopen-able —
# are reassembled on the DISK-backed $DATA_DIR with a tmpfs fallback.
ORCHARD_ICU_DIR="$DATA_DIR/orchard-icu"
if ! mkdir -p "$ORCHARD_ICU_DIR" 2>/dev/null \
   || ! touch "$ORCHARD_ICU_DIR/.writable" 2>/dev/null; then
  ORCHARD_ICU_DIR="/tmp/orchard-runtime/icu"
  echo "[start] WARN: \$DATA_DIR not writable for ICU — falling back to tmpfs (memory pressure risk)"
fi
rm -f "$ORCHARD_ICU_DIR/.writable" 2>/dev/null
export ORCHARD_ICU_DIR
rm -rf /tmp/orchard-runtime/icu 2>/dev/null
prepare_orchard_runtime "/tmp/orchard-runtime" 2>&1 | tee -a "$ORCHARD_LOG"

# 2026-12-15 (root cause of the silent backend deaths): background children of
# start.sh get ORPHANED by `exec node server.js` and the cloud runtime reaps
# orphaned processes SILENTLY (SIGKILL, no log output — orchard.log stayed
# empty, every clinic route degraded to CLINIC_UNAVAILABLE). The supervisor is
# therefore the MAIN process: Orchard and Next are its direct children (PPID =
# tracked main PID) and are not reaped. It also relaunches Orchard on any
# exit (crash / OOM / silent kill) with capped backoff, and exits the
# container when Next dies so the platform sees a real failure.
export ORCHARD_RUNTIME_DIR="/tmp/orchard-runtime"
export ORCHARD_CONTENT_DIR="$ORCHARD_CONTENT"
export ORCHARD_LOG="$ORCHARD_LOG"
# Bootstrap the empty SQLite schema (idempotent; skips existing databases).
node db/boot-db.mjs || echo "[start] WARN: db bootstrap failed (continuing)"

# Owner round (2026-12-30 §8) — attach the owner's clinical portfolio video
# as gallery sample #3 (idempotent: MediaAsset + ContentGallery pin, the
# packaged public/media/clinic-tour.mp4 lands in the instance media dir).
node db/attach-clinic-video.mjs || echo "[start] WARN: clinic video attach failed (continuing)"

# Supervisor (MAIN process) — parents Next (foreground traffic) and the
# Orchard backend child; see .zcode-site-assets/supervisor.mjs.
exec node supervisor.mjs
