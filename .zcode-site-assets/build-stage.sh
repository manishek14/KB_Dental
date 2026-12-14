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
  "$STAGE/tests" "$STAGE/probe-real.js" "$STAGE/hello2.js"
find "$STAGE" -maxdepth 2 \( -name ".env" -o -name ".env.*" \) ! -name "*.example" -delete
rm -f "$STAGE/AGENTS.md" "$STAGE/README.md" "$STAGE/README.fa.md" \
  "$STAGE/Caddyfile" "$STAGE/Dockerfile" "$STAGE/docker-compose.yml" \
  "$STAGE/docker-entrypoint.sh" "$STAGE/eslint.config.mjs" \
  "$STAGE/tailwind.config.ts" "$STAGE/postcss.config.mjs" \
  "$STAGE/components.json" "$STAGE/next.config.ts" \
  "$STAGE/tsconfig.json" "$STAGE/tsconfig.tsbuildinfo" \
  "$STAGE/bun.lock" "$STAGE/pnpm-lock.yaml"

# Prisma runtime files: the query engine binary is required at runtime.
mkdir -p "$STAGE/node_modules/.prisma/client"
cp -rL node_modules/.prisma/client/. "$STAGE/node_modules/.prisma/client/"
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

cp .zcode-site-assets/start.sh "$STAGE/start.sh"
cp .zcode-site-assets/boot-db.mjs "$STAGE/db/boot-db.mjs"
cp .zcode-site-assets/schema.sql "$STAGE/db/schema.sql"
chmod +x "$STAGE/start.sh"

echo "=== STAGE ==="
du -sh "$STAGE"
echo "files: $(find "$STAGE" -type f | wc -l)"
echo "symlinks: $(find "$STAGE" -type l | wc -l)"
echo "largest node_modules entries:"
du -h --max-depth=1 "$STAGE/node_modules" 2>/dev/null | sort -rh | head -6
ls "$STAGE/"
test -f "$STAGE/server.js"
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
echo "=== STAGE OK ==="
