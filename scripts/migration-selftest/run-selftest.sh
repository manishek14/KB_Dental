#!/usr/bin/env bash
# Migration self-test for scripts/sync-content-to-orchard.mjs
# Scenarios: dry-run safety, price guard, doctor account mapping validation,
# idempotent re-run (no duplicates), per-record API failure reporting + exit codes.
#
# Uses a THROWAWAY SQLite database and a MOCK Orchard server — the real
# database and the real Orchard backend are never touched.
set -u
cd "$(dirname "$0")/../.."   # repo root

ROOT="$(pwd)"
WORK="$(mktemp -d /home/z/my-project/.migration-selftest.XXXXXX)"
export DATABASE_URL="file:$WORK/legacy-test.db"
export ORCHARD_BASE_URL="http://127.0.0.1:4599"
export ORCHARD_ADMIN_IDENTIFIER="admin"
export ORCHARD_ADMIN_PASSWORD="secret"
SCRIPT="scripts/sync-content-to-orchard.mjs"

PASS=0; FAIL=0
check() { # check <name> <expected> <actual>
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "PASS: $1 (expected=$2 actual=$3)";
  else FAIL=$((FAIL+1)); echo "FAIL: $1 (expected=$2 actual=$3)"; fi
}

cleanup() { kill "$MOCK_PID" 2>/dev/null; rm -rf "$WORK"; }
trap cleanup EXIT

# ---- setup -------------------------------------------------------------
node scripts/migration-selftest/mock-orchard.mjs >/dev/null 2>&1 &
MOCK_PID=$!
sleep 0.5
# Create the schema in the THROWAWAY database, then seed sample rows.
# Task 0: schema for the throwaway DB comes from the drizzle baseline
# migration (no Prisma in the pipeline anymore).
node scripts/db-migrate.mjs >/dev/null 2>&1 || exit 1
bun scripts/migration-selftest/make-legacy.mjs || exit 1

cat > "$WORK/prices.json" <<'EOF'
{ "svc-composite": 2500000, "svc-whitening": 1800000 }
EOF
cat > "$WORK/doctors-bad.json" <<'EOF'
{ "doc-negar": "u1", "doc-amir": "u999-not-real" }
EOF
cat > "$WORK/doctors-good.json" <<'EOF'
{ "doc-negar": "u1", "doc-amir": "u2" }
EOF

# ---- scenario 1: dry run WITHOUT maps ---------------------------------
# Legacy model has no price column -> both services need mapping; nothing written.
OUT=$(bun "$SCRIPT" --dry-run 2>&1); RC=$?
echo "$OUT" | tail -12
check "S1 dry-run exit code (needsMapping => 2)" 2 "$RC"
check "S1 dry-run created nothing (mock services)" 0 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["services"])')"
check "S1 dry-run created nothing (mock doctors)" 0 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["doctors"])')"
echo "$OUT" | rg -q "NEEDS MAPPING" && check "S1 needsMapping reported" yes yes || check "S1 needsMapping reported" yes no

# ---- scenario 2: real run with price map + INVALID doctor map ---------
OUT=$(bun "$SCRIPT" --price-map "$WORK/prices.json" --doctor-user-map "$WORK/doctors-bad.json" 2>&1); RC=$?
echo "$OUT" | tail -14
check "S2 exit code (1 failed record => 1)" 1 "$RC"
check "S2 services created on mock" 2 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["services"])')"
check "S2 doctors created (invalid mapping rejected)" 1 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["doctors"])')"
echo "$OUT" | rg -q "not a real Orchard account" && check "S2 invalid account reported" yes yes || check "S2 invalid account reported" yes no

# ---- scenario 3: fixed map, re-run => idempotent, no duplicates -------
OUT=$(bun "$SCRIPT" --price-map "$WORK/prices.json" --doctor-user-map "$WORK/doctors-good.json" 2>&1); RC=$?
echo "$OUT" | tail -12
check "S3 second run exit code (all skipped => 0)" 0 "$RC"
check "S3 no duplicate services" 2 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["services"])')"
check "S3 no duplicate doctors" 2 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["doctors"])')"
echo "$OUT" | rg -q "already migrated, skipped" && check "S3 skips reported via LegacySourceId" yes yes || check "S3 skips reported via LegacySourceId" yes no

# ---- scenario 4: API failure for ONE record ---------------------------
curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' \
  -d '{"reset":true,"failTitles":["بلیچینگ دندان"]}' >/dev/null
OUT=$(bun "$SCRIPT" --price-map "$WORK/prices.json" --doctor-user-map "$WORK/doctors-good.json" 2>&1); RC=$?
echo "$OUT" | tail -14
check "S4 exit code (one failed => 1)" 1 "$RC"
echo "$OUT" | rg -q "create FAILED" && check "S4 failure reported per record" yes yes || check "S4 failure reported per record" yes no
check "S4 healthy records still created" 3 "$(curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{}' | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["services"]+d["doctors"])')"

# ---- scenario 5: price 0 in map is rejected ---------------------------
curl -s localhost:4599/mock/control -X POST -H 'Content-Type: application/json' -d '{"reset":true,"failTitles":[]}' >/dev/null
echo '{ "svc-composite": 2500000, "svc-whitening": 0 }' > "$WORK/prices-zero.json"
OUT=$(bun "$SCRIPT" --price-map "$WORK/prices-zero.json" --doctor-user-map "$WORK/doctors-good.json" 2>&1); RC=$?
check "S5 zero price => needsMapping (exit 2)" 2 "$RC"
echo "$OUT" | rg -q "non_positive_price|fabricated FREE" && check "S5 zero price reason reported" yes yes || check "S5 zero price reason reported" yes no

echo
echo "======================================================"
echo "SELFTEST RESULT: PASS=$PASS FAIL=$FAIL"
echo "======================================================"
[ "$FAIL" = "0" ]
