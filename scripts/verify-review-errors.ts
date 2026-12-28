/**
 * Owner round §7 — review eligibility failure taxonomy (live-function test).
 *
 * Drives the REAL findCompletedVisitForPhone against the REAL Orchard base:
 *
 *   1. downtime   — service account creds present + Orchard process killed:
 *                    transport failure must answer reason "unreachable"
 *                    (NOT "auth", NOT "not-found").
 *   2. auth-fail  — creds present but WRONG (Orchard up): rejected login
 *                    must answer reason "auth" (NOT "unreachable").
 *   3. no-creds   — creds absent: server-side configuration failure, its own
 *                    "auth" class (must never read as "no completed visit").
 *
 * The route layer maps these to REVIEW_BACKEND_UNAVAILABLE /
 * REVIEW_BACKEND_AUTH / REVIEW_NOT_ELIGIBLE — three DISTINCT patient-facing
 * answers (verified live against /api/reviews in the round report).
 *
 * Run: bun scripts/verify-review-errors.ts
 * (Kills nothing itself; expects Orchard DOWN for phase 1 — run while the
 * backend loop is stopped, or accept phase 1 reports the down-state.)
 */
import { spawnSync } from "node:child_process";

const ORCHARD = "http://127.0.0.1:3005/orchard";

async function orchardUp(): Promise<boolean> {
  try {
    const res = await fetch(`${ORCHARD}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(3000),
    });
    return res.status > 0;
  } catch {
    return false;
  }
}

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass++;
    console.log(`PASS: ${name}`);
  } else {
    fail++;
    console.error(`FAIL: ${name}${detail ? ` (${detail})` : ""}`);
  }
}

const up = await orchardUp();
console.log(`orchard reachable at start: ${up}`);

// Fresh module instance per scenario so the env reads are honest.
async function scan(env: Record<string, string>) {
  const merged = { ...process.env, ...env };
  const child = spawnSync(
    "bun",
    [
      "-e",
      `const { findCompletedVisitForPhone } = await import('/home/z/my-project/src/lib/api/staff-appointments');
       const r = await findCompletedVisitForPhone('09120000099');
       console.log(JSON.stringify(r));`,
    ],
    {
      cwd: "/home/z/my-project",
      env: merged,
      encoding: "utf8",
      timeout: 30_000,
    },
  );
  const line = child.stdout.trim().split("\n").pop() ?? "{}";
  try {
    return JSON.parse(line) as
      | { ok: true; appointmentId: string }
      | { ok: false; reason: string };
  } catch {
    return { ok: false, reason: `no-output: ${child.stderr.slice(0, 120)}` };
  }
}

// ---- 1. downtime: creds present, backend down ---------------------------
if (!up) {
  const r1 = await scan({
    ORCHARD_ADMIN_IDENTIFIER: "probe-user",
    ORCHARD_ADMIN_PASSWORD: "probe-pass",
  });
  check(
    "downtime -> reason 'unreachable'",
    !r1.ok && r1.reason === "unreachable",
    JSON.stringify(r1),
  );
} else {
  console.log("SKIP (phase 1): Orchard is up — kill the backend loop and re-run for the downtime branch.");
}

// ---- 2. auth-fail: Orchard up, WRONG creds ------------------------------
if (up) {
  const r2 = await scan({
    ORCHARD_ADMIN_IDENTIFIER: "probe-wrong-user",
    ORCHARD_ADMIN_PASSWORD: "probe-wrong-pass",
  });
  check(
    "wrong creds (Orchard up) -> reason 'auth'",
    !r2.ok && r2.reason === "auth",
    JSON.stringify(r2),
  );
} else {
  console.log("SKIP (phase 2): Orchard is down — bring it up and re-run.");
}

// ---- 3. no-creds: configuration failure -> its own 'auth' class ---------
const r3 = await scan({ ORCHARD_ADMIN_IDENTIFIER: "", ORCHARD_ADMIN_PASSWORD: "" });
check(
  "missing creds -> reason 'auth' (config failure class)",
  !r3.ok && r3.reason === "auth",
  JSON.stringify(r3),
);

console.log(`\nREVIEW-ERROR-TAXONOMY RESULT: PASS=${pass} FAIL=${fail}`);
process.exit(fail === 0 ? 0 : 1);
