#!/usr/bin/env bash
# Builds the Next.js app and assembles the ZCode Sites stage in ONE atomic
# run.
#
# CRITICAL CONTEXT (why this script looks the way it does):
# 1. The platform sweeper periodically deletes `node_modules` directories
#    under /home/z/my-project — including .next/standalone AND any stage
#    directory inside the project. The stage therefore lives OUTSIDE the
#    project (/home/z/kb-dental-stage) and is assembled immediately after
#    the build finishes.
# 2. The traced standalone node_modules of a pnpm project keeps SYMLINK
#    layout; the cloud file store does not preserve symlinks, which made
#    every require() fail. tar -h materializes everything into real files.
# 3. The Turbopack build emits hashed external module dirs
#    (e.g. @prisma/client-<16hex>) that the runtime requires verbatim; they
#    only exist in the traced node_modules, so the traced tree is mandatory.
set -euo pipefail
cd /home/z/my-project

STAGE=/home/z/kb-dental-stage

# Runner-neutral build (pnpm-migration coordination, P0-1): npm ships with
# Node everywhere, so the stage build never depends on bun or pnpm binaries
# being installed. It only RUNS package.json scripts; whichever package
# manager installed node_modules keeps working unchanged.
npm run build

rm -rf "$STAGE"
mkdir -p "$STAGE/db"
# Optional SMS provider credentials (site-owner-provided, gitignored, never
# committed): if sms.env exists at the project root it ships to the instance
# so start.sh can wire Banafsheh__Sms__* at boot. Absent file = no-op; the
# .env FATAL guards below are unaffected (sms.env is not an .env file).
if [ -f /home/z/my-project/sms.env ]; then
  cp /home/z/my-project/sms.env "$STAGE/sms.env" && chmod 600 "$STAGE/sms.env"
  echo "sms.env staged (600)"
fi
cp -a .next/standalone/. "$STAGE/"
cp -a public/. "$STAGE/public/"

# Materialize node_modules as a plain (symlink-free) tree from the stage's
# own copy (immune to .next being swept mid-way).
mv "$STAGE/node_modules" "$STAGE/node_modules_traced"
test -f "$STAGE/node_modules_traced/next/dist/server/next-server.js" \
  || { echo "FATAL: traced node_modules incomplete (sweeper race) — rerun"; exit 1; }
mkdir -p "$STAGE/node_modules"
tar -C "$STAGE/node_modules_traced" -h -cf - . | tar -C "$STAGE/node_modules" -xf -
rm -rf "$STAGE/node_modules_traced"

# Sanity: every traced symlink must have been dereferenced, nothing dangling.
DANGLING=$(find "$STAGE/node_modules" -type l ! -exec test -e {} \; -print | wc -l)
if [ "$DANGLING" != "0" ]; then echo "FATAL: $DANGLING dangling symlinks"; exit 1; fi

# Turbopack hashed-external healing (2026-12-22 owner round): the build emits
# virtual packages (e.g. @prisma/client-<16hex>) that the compiled chunks
# require VERBATIM — `a.x("@prisma/client-<hash>", () => require("@prisma/client-<hash>"))`.
# Turbopack materializes them as real dirs under the PROJECT node_modules and
# records them in the trace, but the platform sweeper reliably deletes them
# between `next build` and this assembly (observed twice on 2026-12-22), which
# silently ships a package whose SERVER chunks crash on first DB touch
# ("Cannot read properties of undefined (reading 'findMany')" behind
# dbReadSafe's fail-soft console error). Heal by reconstructing the shim: the
# hashed package is an identity re-export of its base package, which IS
# shipped in the stage tree (verified 20-model DMMF). A missing BASE package
# is still fatal.
HEALED=0
while IFS= read -r _hash_pkg; do
  _hash_pkg="${_hash_pkg#*:}"
  if [ ! -d "$STAGE/node_modules/$_hash_pkg" ]; then
    _base_pkg="$(printf '%s' "$_hash_pkg" | sed 's/-[0-9a-f]\{16\}$//')"
    if [ -d "$STAGE/node_modules/$_base_pkg" ]; then
      mkdir -p "$STAGE/node_modules/$_hash_pkg"
      printf '{"name":"%s","version":"1.0.0","main":"index.js"}\n' "$_hash_pkg" \
        > "$STAGE/node_modules/$_hash_pkg/package.json"
      printf '// Sweeper-race healing (build-stage.sh): Turbopack hashed external\n// reconstructed as an identity re-export of the real package.\nmodule.exports = require("%s");\n' "$_base_pkg" \
        > "$STAGE/node_modules/$_hash_pkg/index.js"
      echo "healed hashed external: $_hash_pkg -> re-export of $_base_pkg"
      HEALED=$((HEALED + 1))
    else
      echo "FATAL: hashed external $_hash_pkg missing AND base $_base_pkg not in stage"
      exit 1
    fi
  fi
done < <(rg -o --no-filename '@[a-z0-9-]+/[a-z0-9._-]+-[0-9a-f]{16}' \
  "$STAGE/.next/server/chunks" "$STAGE/.next/server/app" 2>/dev/null | sort -u || true)
echo "hashed external check: complete (healed=$HEALED)"

# Repair tracing stubs: Next's standalone tracing emits manifest-only dirs for
# some packages (e.g. @swc/helpers — its esm/* files load through the
# require-hook with dynamic paths and are never statically traced). Copy the
# full real package from the project store for every such stub.
cd "$STAGE/node_modules"
STUBS=""
for d in */ @*/*/; do
  pkg="${d%/}"
  # skip Turbopack hashed-external dirs (@prisma/client-<16hex>) — they are
  # generated artifacts, not stubs; also skip bare @scope containers.
  case "$pkg" in
    *-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) continue ;;
    @*) [ -d "${d%/}" ] || continue ;;
  esac
  has_js=$(find "$pkg" -maxdepth 4 \( -name "*.js" -o -name "*.cjs" -o -name "*.node" -o -name "*.mjs" \) -print -quit 2>/dev/null)
  [ -n "$has_js" ] || STUBS="$STUBS $pkg"
done
for pkg in $STUBS; do
  real=$(readlink -f "/home/z/my-project/node_modules/$pkg" 2>/dev/null || true)
  if [ -z "$real" ] || [ ! -e "$real" ]; then
    flat=$(printf '%s' "$pkg" | sed 's|/|+|g')
    real=$(ls -d /home/z/my-project/node_modules/.pnpm/${flat}@*/node_modules/$pkg 2>/dev/null | head -1 || true)
  fi
  if [ -n "$real" ] && [ -e "$real" ]; then
    rm -rf "$pkg"
    cp -rL "$real" "$pkg"
    echo "repaired stub: $pkg"
  else
    echo "FATAL: stub $pkg has no full package to repair from"; exit 1
  fi
done
cd /home/z/my-project

# Prune traced-but-never-executed project files (whole-project tracing is
# triggered by the dynamic path.resolve in src/lib/db.ts) and everything the
# cloud package contract forbids or does not need.
rm -rf "$STAGE/.next/cache" \
  "$STAGE/backend" "$STAGE/backups" "$STAGE/upload" \
  "$STAGE/audit-screens" "$STAGE/deploy" "$STAGE/examples" \
  "$STAGE/mini-services" "$STAGE/scripts" "$STAGE/prisma" \
  "$STAGE/db/custom.db" "$STAGE/db/custom.db-journal" \
  "$STAGE/docs" "$STAGE/skills" "$STAGE/src" \
  "$STAGE/tests" "$STAGE/probe-real.js" "$STAGE/hello2.js" "$STAGE/dev.log" \
  "$STAGE/screenshots" \
  "$STAGE/tool-results"
# Workspace plumbing the whole-project trace sweeps in (2026-12-29): the
# dynamic path.resolve in src/lib/db.ts traces EVERY file under the project
# root — including the .git object store (~243 MB), the deploy tooling dirs
# and this session's tool outputs. None of it is reachable at runtime and
# .git alone blew the 400 MB unpacked package contract.
rm -rf "$STAGE/.git" "$STAGE/.github" "$STAGE/.zscripts" \
  "$STAGE/.zcode-site-assets" "$STAGE/.zcode-site.json" \
  "$STAGE/.certs" "$STAGE/.dockerignore" "$STAGE/.dotnet-install.sh" \
  "$STAGE/.env.example"
find "$STAGE" -maxdepth 2 \( -name ".env" -o -name ".env.*" \) ! -name "*.example" -delete
rm -f "$STAGE/AGENTS.md" "$STAGE/README.md" "$STAGE/README.fa.md" \
  "$STAGE/Caddyfile" "$STAGE/Dockerfile" "$STAGE/docker-compose.yml" \
  "$STAGE/docker-entrypoint.sh" "$STAGE/eslint.config.mjs" \
  "$STAGE/tailwind.config.ts" "$STAGE/postcss.config.mjs" \
  "$STAGE/components.json" "$STAGE/next.config.ts" \
  "$STAGE/tsconfig.json" "$STAGE/tsconfig.tsbuildinfo" \
  "$STAGE/bun.lock" "$STAGE/pnpm-lock.yaml"

# Prisma runtime files: the query engine binary is required at runtime.
# The GENERATED client dir is resolved dynamically (2026-12-15): under pnpm
# the top-level node_modules/.prisma does NOT exist — the generated client
# sits next to the real @prisma/client package inside the .pnpm virtual
# store (…/@prisma+client@…/node_modules/.prisma/client). require.resolve
# returns the realpath (symlinks dereferenced), whose grandparent node_modules
# always contains .prisma/client — under npm AND pnpm layouts alike.
# base is the package DIR (dirname strips the package.json filename segment),
# then ../.. climbs @prisma/client -> node_modules of the pnpm virtual store.
PRISMA_REAL_PKG="$(node -e 'console.log(require.resolve("@prisma/client/package.json"))')"
PRISMA_GEN_DIR="$(node -e 'const p=require("path");console.log(p.resolve(p.dirname(process.argv[1]),"../../.prisma/client"))' "$PRISMA_REAL_PKG")"
test -f "$PRISMA_GEN_DIR/index.js" || { echo "FATAL: generated prisma client not found at $PRISMA_GEN_DIR"; exit 1; }
echo "prisma gen dir: $PRISMA_GEN_DIR"
mkdir -p "$STAGE/node_modules/.prisma/client"
cp -rL "$PRISMA_GEN_DIR/." "$STAGE/node_modules/.prisma/client/"
mkdir -p "$STAGE/node_modules/@prisma/engines"
cp -rL node_modules/@prisma/engines/. "$STAGE/node_modules/@prisma/engines/" 2>/dev/null || true
rm -f "$STAGE/node_modules/@prisma/engines/libschema_engine"*
# The generated client require()s @prisma/client/runtime/library.js at RUNTIME
# — a dynamically loaded file the tracer does not reliably include. Ship the
# full real package (deterministic; ~2 MB) instead of trusting the trace.
rm -rf "$STAGE/node_modules/@prisma/client"
mkdir -p "$STAGE/node_modules/@prisma/client"
cp -rL node_modules/@prisma/client/. "$STAGE/node_modules/@prisma/client/"

# Lifecycle-script neutralization (WARMUP_FAILED root cause #2, 2026-12-12):
# the cloud unpack executes install lifecycle scripts against /app. The app
# package ships "postinstall": "prisma generate", and @prisma/client carries
# its own postinstall generator. Both call `prisma generate`, which needs the
# prisma/ schema folder — pruned from the package by design. The generate
# fails and npm ROLLS BACK node_modules/@prisma/client entirely (observed:
# /app/node_modules/@prisma/client missing in the deployed container), so the
# pre-generated client cannot resolve its runtime and every server render
# 500s. The client is fully pre-generated and shipped below; no generate may
# ever run in the cloud.
node -e '
const fs = require("fs");
for (const p of process.argv.slice(1)) {
  try {
    const j = JSON.parse(fs.readFileSync(p, "utf8"));
    if (j.scripts && j.scripts.postinstall) {
      delete j.scripts.postinstall;
      fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
      console.log("stripped postinstall: " + p);
    }
  } catch (e) {
    console.log("WARN: could not patch " + p + ": " + e.message);
  }
}
' "$STAGE/package.json" "$STAGE/node_modules/@prisma/client/package.json"

# Self-contained generated client (WARMUP_FAILED root cause #3, 2026-12-12):
# the cloud deployment drops node_modules/@prisma/client ENTIRELY (observed
# via a temporary diag fs probe on every deploy, independent of the
# lifecycle scripts above), while node_modules/.prisma/client survives. The
# generated index.js/edge.js/wasm.js require('@prisma/client/runtime/...') —
# unresolvable without the package. Vendor the full @prisma/client INSIDE
# the surviving .prisma/client dir and rewrite the generated requires to
# relative paths so the client needs nothing outside its own directory.
VENDOR="$STAGE/node_modules/.prisma/client/vendor-prisma"
rm -rf "$VENDOR"
mkdir -p "$VENDOR"
cp -rL node_modules/@prisma/client/. "$VENDOR/"
for _f in "$STAGE/node_modules/.prisma/client"/*.js; do
  sed -i "s|require('@prisma/client/|require('./vendor-prisma/|g; s|require(\"@prisma/client/|require(\"./vendor-prisma/|g" "$_f"
done
echo "vendored prisma client into .prisma/client/vendor-prisma"

# Package completeness guard (WARMUP_FAILED root cause, 2026-12-12):
# Turbopack's file tracer emits PARTIAL packages for anything loaded through
# dynamic require hooks — @prisma/client (runtime/library.js is require()d by
# the generated client at runtime), @swc/helpers (cjs/), @img/sharp loaders.
# A partial tree WORKS in local stage runs (Node resolves the missing file
# through the real project node_modules up the directory tree) and 500s in
# the cloud where /app has no parent store. Audit every top-level package,
# repair the incomplete ones from the project store, re-audit, and fail the
# build if anything is still incomplete.
AUDIT_STAGE() {
  node -e '
const fs=require("fs");
const stage=process.argv[1], real=process.argv[2];
const bad=[];
// main/exports entry resolvable in THIS base?
function hasMain(base,p){
  const pj=base+"/"+p+"/package.json";
  if(!fs.existsSync(pj)) return null;
  try{
    const m=JSON.parse(fs.readFileSync(pj,"utf8"));
    const main=m.main||"index.js";
    if(typeof main!=="string") return null;
    if(fs.existsSync(base+"/"+p+"/"+main)) return true;
    if(m.exports){const e=m.exports["."]||m.exports;
      const cand=[e&&e.require,e&&e.default,e&&e.import].flat(2).filter(x=>typeof x==="string");
      if(cand.some(c=>fs.existsSync(base+"/"+p+"/"+c))) return true;}
    return false;
  }catch{return null;}
}
for(const dir of fs.readdirSync(stage)){
  if(dir.startsWith(".")) continue;
  const subs=dir.startsWith("@")?fs.readdirSync(stage+"/"+dir).map(s=>dir+"/"+s):[dir];
  for(const p of subs){
    const s=hasMain(stage,p);
    // Flag ONLY a partial copy: the stage package cannot resolve its entry
    // while the real store package can. Packages whose real store copy also
    // has no main (sharp loader packages loaded by subpath) are fine.
    if(s===false && hasMain(real,p)===true) bad.push(p);
  }
}
process.stdout.write(bad.join("\n"));
' "$STAGE/node_modules" "/home/z/my-project/node_modules"
}
REPAIR_PKG() {
  local pkg="$1"
  local real
  real=$(readlink -f "/home/z/my-project/node_modules/$pkg" 2>/dev/null || true)
  if [ -z "$real" ] || [ ! -e "$real" ]; then
    local flat
    flat=$(printf '%s' "$pkg" | sed 's|/|+|g')
    real=$(ls -d /home/z/my-project/node_modules/.pnpm/${flat}@*/node_modules/$pkg 2>/dev/null | head -1 || true)
  fi
  if [ -n "$real" ] && [ -e "$real" ]; then
    rm -rf "$STAGE/node_modules/$pkg"
    mkdir -p "$STAGE/node_modules/$pkg"
    cp -rL "$real/." "$STAGE/node_modules/$pkg/"
    echo "repaired package: $pkg"
  else
    echo "FATAL: no real package to repair $pkg from"; exit 1
  fi
}
INCOMPLETE=$(AUDIT_STAGE || true)
for pkg in $INCOMPLETE; do REPAIR_PKG "$pkg"; done
STILL=$(AUDIT_STAGE || true)
if [ -n "$STILL" ]; then
  echo "FATAL: packages still incomplete after repair:"
  echo "$STILL"
  exit 1
fi
echo "package completeness: OK"

# ---------------------------------------------------------------------------
# Dead-weight slim (2026-12-14): the traced tree ships several hundred MB the
# cloud runtime never touches. Every removal below is evidence-based:
#
# 1. @prisma/client/runtime — ~73 MB. The generated client in .prisma/client
#    was rewritten to require('./vendor-prisma/...'), so the real
#    @prisma/client package is only a stub whose main entry is default.js
#    (re-exports .prisma/client/default). Its runtime/ dir is never resolved.
# 2. vendor-prisma/runtime — only library.js executes under Node SSR
#    (generated index.js requires ./vendor-prisma/runtime/library.js).
#    edge.js / wasm engine stubs / query_engine_bg.*.wasm-base64.* (tens of
#    MB of base64 WASM for OTHER databases) are inert here.
# 3. @prisma/engines — the generated client loads its query engine from
#    .prisma/client/libquery_engine-debian-openssl-3.0.x.so.node (guarded
#    below). Duplicate engine binaries in @prisma/engines are dead weight.
# 4. @img/sharp-*linuxmusl* — Alpine (musl) binaries; the cloud is Debian
#    glibc and loads the -linux-x64 loaders only.
rm -rf "$STAGE/node_modules/@prisma/client/runtime" \
       "$STAGE/node_modules/@prisma/client/generator-build"
if [ -d "$STAGE/node_modules/.prisma/client/vendor-prisma/runtime" ]; then
  (
    cd "$STAGE/node_modules/.prisma/client/vendor-prisma/runtime"
    ls | grep -vE '^(library\.js|index\.js|index-browser\.js|index\.d\.ts|package\.json)$' | xargs -r rm -rf
  )
fi
find "$STAGE/node_modules/@prisma/engines" -maxdepth 1 -type f \
  \( -name '*.so.node' -o -name '*.exe' -o -name '*.dll' \) -delete 2>/dev/null || true
rm -rf "$STAGE/node_modules/@img/sharp-libvips-linuxmusl-x64" \
       "$STAGE/node_modules/@img/sharp-linuxmusl-x64"

# ---------------------------------------------------------------------------
# Orchard Core backend (2026-12-14): the deployment used to point
# ORCHARD_BASE_URL at the sandbox public edge, which dies on every sandbox
# recycle (observed: k133pa3kb6x1-d.space-z.ai edge 500 after recycle). The
# backend is now a SINGLE-FILE self-contained publish (~126 MB compressed
# bundle) shipped INSIDE the package and bound to 127.0.0.1:3005. All clinic
# calls are server-to-server from Next API routes, so the backend needs no
# public exposure. Source: Release publish of the deploy worktree
# (backend content identical to main — verified git diff 2f4b259..90b22aa).
ORCHARD_PUBLISH=/home/z/my-project/backend/publish-production
ORCHARD_RECIPES=/home/z/my-project/backend/src/Modules/Banafsheh.Identity/Recipes
if [ ! -x "$ORCHARD_PUBLISH/Banafsheh.Web" ]; then
  echo "FATAL: $ORCHARD_PUBLISH/Banafsheh.Web missing — run dotnet publish first"; exit 1
fi
mkdir -p "$STAGE/orchard/Recipes"
cp "$ORCHARD_PUBLISH/Banafsheh.Web" "$STAGE/orchard/Banafsheh.Web"
cp "$ORCHARD_PUBLISH/appsettings.json" "$STAGE/orchard/appsettings.json"
[ -f "$ORCHARD_PUBLISH/libe_sqlite3.so" ] && cp "$ORCHARD_PUBLISH/libe_sqlite3.so" "$STAGE/orchard/"
# Package contract: NO file may exceed 25 MB, and the compressed single-file
# bundle is ~121 MB. Ship it as 20 MB part files; start.sh reassembles the
# executable into \$DATA_DIR (writable) before the first boot.
split -b 20m -d "$STAGE/orchard/Banafsheh.Web" "$STAGE/orchard/Banafsheh.Web.part-"
rm -f "$STAGE/orchard/Banafsheh.Web"
PARTS=$(find "$STAGE/orchard" -name 'Banafsheh.Web.part-*' | wc -l)
[ "$PARTS" -ge 2 ] || { echo "FATAL: orchard exe split produced $PARTS parts"; exit 1; }
echo "orchard exe shipped as $PARTS parts"
# ICU globalization libraries (2026-12-14): the cloud container has NO libicu
# and .NET FailFasts at host init ("Couldn't find a valid ICU package"),
# killing every clinic call (observed via the temporary /api/diag/orchard
# route).
#
# TWO constraints discovered live:
# 1. .NET probes ONLY VERSIONED names (libicui18n.so.<major>, descending from
#    its compiled-in maximum = 72 for .NET 8); unversioned names are ignored.
# 2. The build machine runs glibc 2.41 — ICU 76 binaries from this distro
#    require GLIBC_2.38 symbols and cannot dlopen on the cloud (Debian 12,
#    glibc 2.36). OBSERVED: files staged correctly, probe still failed.
#
# => ship Debian 12's libicu72 (72.1-3+deb12u1): glibc ≤2.34-compatible AND
#    named .72 — exactly the FIRST name .NET 8 probes. libicudata (~31 MB)
#    ships as 20 MB parts and start.sh reassembles it next to the executable.
#    Invariant-globalization mode was rejected deliberately: without ICU the
#    runtime loses the tz database and Asia/Tehran appointment scheduling
#    breaks. (A invariant last-resort relaunch still exists in start.sh.)
mkdir -p "$STAGE/orchard/icu"
ICU72_DIR=/home/z/vendor-icu72
if [ ! -f "$ICU72_DIR/libicuuc.so.72" ]; then
  echo "fetching Debian 12 libicu72 (glibc 2.36-compatible) ..."
  mkdir -p "$ICU72_DIR" /tmp/icu72-extract
  curl -fsSL -o /tmp/libicu72.deb \
    "http://deb.debian.org/debian/pool/main/i/icu/libicu72_72.1-3+deb12u1_amd64.deb" \
    || curl -fsSL -o /tmp/libicu72.deb \
    "http://deb.debian.org/debian/pool/main/i/icu/libicu72_72.1-3_amd64.deb"
  dpkg-deb -x /tmp/libicu72.deb /tmp/icu72-extract
  for f in libicuuc.so.72 libicui18n.so.72 libicudata.so.72; do
    cp -L "/tmp/icu72-extract/usr/lib/x86_64-linux-gnu/$f" "$ICU72_DIR/$f"
  done
fi
[ -f "$ICU72_DIR/libicuuc.so.72" ] \
  || { echo "FATAL: vendor-icu72 missing and download failed"; exit 1; }
cp -L "$ICU72_DIR/libicui18n.so.72" "$STAGE/orchard/icu/libicui18n.so.72"
cp -L "$ICU72_DIR/libicuuc.so.72" "$STAGE/orchard/icu/libicuuc.so.72"
cp -L "$ICU72_DIR/libicudata.so.72" "$STAGE/orchard/icu/libicudata.so.72"
# 2026-12-29 incident: the cloud /tmp/orchard-runtime ended up with 0-BYTE
# libicui18n.so.72 + libicuuc.so.72 while the 31 MB libicudata (shipped as
# split parts) reassembled perfectly — .NET then FailFasts at host init
# ("Couldn't find a valid ICU package") and every shell-scoped API 500s.
# Whole-file copies are therefore BANNED from the package: all three ICU
# libraries ship as 20 MB parts and start.sh reassembles + size-verifies
# each one, so a truncated package can never boot half-dead again.
for icu_lib in libicudata.so.72 libicui18n.so.72 libicuuc.so.72; do
  split -b 20m -d "$STAGE/orchard/icu/$icu_lib" "$STAGE/orchard/icu/$icu_lib.part-"
  rm -f "$STAGE/orchard/icu/$icu_lib"
done
ICU_PARTS=$(find "$STAGE/orchard/icu" -name '*.so.72.part-*' | wc -l)
[ "$ICU_PARTS" -ge 4 ] || { echo "FATAL: ICU split produced $ICU_PARTS parts"; exit 1; }
# Guard: every staged ICU part must be non-empty (the 2026-12-29 failure mode).
for p in "$STAGE"/orchard/icu/*.part-*; do
  [ -s "$p" ] || { echo "FATAL: zero-byte ICU part $p"; exit 1; }
done
echo "icu libs shipped as $ICU_PARTS parts: $(ls "$STAGE/orchard/icu" | tr '\n' ' ')"
# Package-budget fix (2026-12-17): wwwroot (36K) + Localization (45M) are NOT
# used at runtime — start.sh stages ONLY appsettings + the recipe into the
# content root and the public clinic APIs never serve Orchard static assets
# (satellites degrade to invariant English instead of breaking modules).
# Shipping 45 MB of satellites against the 512 MB instance disk (package and
# /data share it) starved /data of headroom: SQLite App_Data creation hit
# ENOSPC, Orchard crashed before it could log, supervisor log appends silently
# failed (log() catches), and every identity/clinic route degraded to
# AUTH_BACKEND_UNAVAILABLE. Skipped entirely.
[ -d "$ORCHARD_PUBLISH/wwwroot" ] && cp -rL "$ORCHARD_PUBLISH/wwwroot" "$STAGE/orchard/"
# AutoSetup provisions the site from the Banafsheh.Setup recipe on first boot;
# without it the site comes up without roles/theme steps. Ship it ONLY as the
# start.sh copy source (orchard/Recipes): start.sh stages it into the runtime
# content root. Shipping it at BOTH the application base and the content root
# made Orchard's SetupService harvest TWO recipes named "Banafsheh.Setup" and
# AutoSetup crashed with "Sequence contains more than one matching element".
if [ ! -f "$ORCHARD_RECIPES/Banafsheh.Setup.recipe.json" ]; then
  echo "FATAL: Banafsheh.Setup.recipe.json missing at $ORCHARD_RECIPES"; exit 1
fi
# Ship OUTSIDE orchard/ (base dir): the recipe must exist at EXACTLY ONE
# runtime location — the staged content root — or Orchard's SetupService
# harvests TWO recipes named "Banafsheh.Setup" and AutoSetup crashes with
# "Sequence contains more than one matching element". start.sh copies it
# from orchard-recipe/ into the content root.
mkdir -p "$STAGE/orchard-recipe"
cp "$ORCHARD_RECIPES/Banafsheh.Setup.recipe.json" "$STAGE/orchard-recipe/"
test -f "$STAGE/orchard/Recipes/Banafsheh.Setup.recipe.json" && rm -rf "$STAGE/orchard/Recipes"
echo "orchard backend bundled: $(du -sh "$STAGE/orchard" | cut -f1)"

# Turbopack emits hashed external dirs under .next/node_modules as SYMLINKS;
# the cloud file store does not preserve symlinks (see header), so every
# linked entry must be materialized into a real directory before packaging.
# Under a pnpm install the hashed-external links point INTO the pnpm virtual
# store, so this MUST run before the store is dropped below (npm layouts
# have real dirs here and the loop is a no-op). readlink -f returns EMPTY
# for an unresolvable target — treat that as fatal with the raw link text.
while IFS= read -r l; do
  tgt=$(readlink -f "$l") || true
  if [ -z "$tgt" ] || [ ! -e "$tgt" ]; then
    echo "FATAL: .next symlink with unresolvable target: $l -> $(readlink "$l" 2>/dev/null)"; exit 1
  fi
  rm -f "$l"
  cp -rL "$tgt" "$l"
done < <(find "$STAGE/.next" -type l)

# pnpm plumbing (2026-12-15): the traced standalone tree of a pnpm install
# resolves transitive deps (e.g. next -> @next/env, observed live: server
# crashed with MODULE_NOT_FOUND '@next/env') through node_modules/.pnpm —
# the virtual store holding FULL package bodies (112 MB) that also DUPLICATE
# the top-level packages; shipping both copies blew the 400 MB unpacked cap
# (449 MB measured). Fix: HOIST every store package body into the flat
# top-level layout (what npm produces and what the pre-pnpm deployment
# shipped successfully), then drop the store. Node's normal upward lookup
# then resolves every require. Direct deps already at top level keep their
# traced copy; scoped packages are hoisted under their scope dir.
if [ -d "$STAGE/node_modules/.pnpm" ]; then
  for vdir in "$STAGE"/node_modules/.pnpm/*/node_modules "$STAGE"/node_modules/.pnpm/*/node_modules/@*; do
    [ -d "$vdir" ] || continue
    case "$vdir" in
      */node_modules/@*)
        # scope container: hoist each scoped package under the same scope
        scope=$(basename "$vdir")
        for sub in "$vdir"/*; do
          [ -d "$sub" ] || continue
          dest="$STAGE/node_modules/$scope/$(basename "$sub")"
          if [ ! -d "$dest" ]; then
            mkdir -p "$(dirname "$dest")"
            cp -rL "$sub" "$dest" 2>/dev/null || true
          fi
        done
        ;;
      *)
        for sub in "$vdir"/*; do
          [ -d "$sub" ] || continue
          name=$(basename "$sub")
          case "$name" in @*) continue ;; esac
          dest="$STAGE/node_modules/$name"
          if [ ! -d "$dest" ]; then
            cp -rL "$sub" "$dest" 2>/dev/null || true
          fi
        done
        ;;
    esac
  done
  rm -rf "$STAGE/node_modules/.pnpm" \
         "$STAGE/node_modules/.modules.yaml" \
         "$STAGE/node_modules/.pnpm-workspace-state.json"
fi

# @swc/helpers partial trace under pnpm (2026-12-15): the traced copy carries
# cjs/ but NOT esm/ — its esm files load at runtime through Next's require
# hook with dynamic paths (see stub-repair note above) and the entry-based
# audit cannot see them. Copy the FULL real package when the esm entry is
# missing; the final tests below fail the build otherwise.
if [ ! -f "$STAGE/node_modules/@swc/helpers/esm/_interop_require_default.js" ]; then
  real=$(readlink -f "/home/z/my-project/node_modules/@swc/helpers" 2>/dev/null || true)
  # @swc/helpers is a TRANSITIVE dep: pnpm does not hoist it to the project's
  # top-level node_modules — locate it inside the .pnpm virtual store instead
  # (same fallback REPAIR_PKG uses).
  if [ -z "$real" ] || [ ! -e "$real" ]; then
    real=$(ls -d /home/z/my-project/node_modules/.pnpm/@swc+helpers@*/node_modules/@swc/helpers 2>/dev/null | head -1 || true)
  fi
  if [ -n "$real" ] && [ -e "$real" ]; then
    rm -rf "$STAGE/node_modules/@swc/helpers"
    mkdir -p "$STAGE/node_modules/@swc/helpers"
    cp -rL "$real/." "$STAGE/node_modules/@swc/helpers/"
    echo "repaired partial @swc/helpers (esm files)"
  else
    echo "FATAL: @swc/helpers esm missing and no real package to repair from"; exit 1
  fi
fi

cp .zcode-site-assets/start.sh "$STAGE/start.sh"
cp .zcode-site-assets/supervisor.mjs "$STAGE/supervisor.mjs"
cp .zcode-site-assets/boot-db.mjs "$STAGE/db/boot-db.mjs"

# Regenerate db/schema.sql from the CURRENT prisma schema on EVERY stage
# build — the cloud runtime persists its SQLite in $DATA_DIR and boot-db.mjs
# migrates it forward from this DDL. A stale asset silently rots: the
# 2026-12-21 deploy shipped a 12-15 schema.sql without
# ContentArticle.imagesJson, the persisted DB never gained the column and
# every content query failed (home news boundary error → React #441).
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma \
  --script > "$STAGE/db/schema.sql"
test -s "$STAGE/db/schema.sql" || { echo "FATAL: schema.sql regeneration produced nothing"; exit 1; }
cp "$STAGE/db/schema.sql" .zcode-site-assets/schema.sql
chmod +x "$STAGE/start.sh"

echo "=== STAGE ==="
du -sh "$STAGE"
echo "files: $(find "$STAGE" -type f | wc -l)"
echo "symlinks: $(find "$STAGE" -type l | wc -l)"
echo "largest node_modules entries:"
du -h --max-depth=1 "$STAGE/node_modules" 2>/dev/null | sort -rh | head -6
ls "$STAGE/"
test -f "$STAGE/server.js"
test -f "$STAGE/supervisor.mjs"
test -f "$STAGE/orchard/Banafsheh.Web.part-00"
test -f "$STAGE/orchard/appsettings.json"
test -f "$STAGE/orchard/icu/libicui18n.so.72.part-00"
test -f "$STAGE/orchard/icu/libicuuc.so.72.part-00"
test -f "$STAGE/orchard/icu/libicudata.so.72.part-00"
test -f "$STAGE/orchard-recipe/Banafsheh.Setup.recipe.json"
test -f "$STAGE/node_modules/next/dist/server/next-server.js"
test -f "$STAGE/node_modules/@swc/helpers/esm/_interop_require_default.js"
test -f "$STAGE/node_modules/.prisma/client/libquery_engine-debian-openssl-3.0.x.so.node"
test -f "$STAGE/node_modules/sharp/lib/index.js"
# Turbopack hashed externals must exist as real dirs in node_modules.
HASHED=$(find "$STAGE/node_modules" -maxdepth 2 -type d -name "*-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]" | wc -l)
echo "hashed external dirs: $HASHED"
for d in $(find "$STAGE/node_modules" -maxdepth 2 -type d -name "*-[0-9a-f]\{16\}" 2>/dev/null); do
  test -e "$d/package.json" || test -e "$d/index.js" || test -e "$d/default.js" || { echo "FATAL: hashed external $d has no entry"; exit 1; }
done
if find "$STAGE" \( -name ".env" -o -name ".env.*" \) ! -name "*.example" | grep -q .; then
  echo "FATAL: .env leaked into stage"; exit 1
fi
test ! -e "$STAGE/.git" || { echo "FATAL: .git leaked into stage (package contract)"; exit 1; }
test ! -e "$STAGE/.zcode-site.json" || { echo "FATAL: .zcode-site.json leaked into stage"; exit 1; }
echo "=== STAGE OK ==="
