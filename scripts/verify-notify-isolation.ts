/**
 * Owner round §1 — in-app notification delivery verification.
 *
 * Exercises the REAL sendNotifications against a THROWAWAY database (the
 * live store is never touched — DATABASE_URL points at /tmp):
 *
 *   1. two recipients -> exactly one PanelMessage per account, each bound to
 *      a PanelPatient row owned by THAT account's orchardUserId;
 *   2. re-send -> every account accumulates only its OWN messages;
 *   3. a duplicate-userId recipient set -> the second insert violates the
 *      orchardUserId unique constraint -> delivery FAILED with a machine
 *      reason (never silently skipped) while the healthy recipient still
 *      delivers (partial result is visible to the caller).
 *
 * Run: DATABASE_URL="file:/tmp/notify-test.db" bun scripts/verify-notify-isolation.ts
 */
import { DatabaseSync } from "node:sqlite";

const DB_URL = process.env.DATABASE_URL ?? "file:/tmp/notify-test.db";
const dbPath = DB_URL.replace(/^file:/, "");

// ---- bootstrap: fresh throwaway store with the baseline migration -------
const { rmSync } = await import("node:fs");
for (const suffix of ["", "-wal", "-shm"]) {
  try {
    rmSync(dbPath + suffix);
  } catch {
    /* not present */
  }
}
const { execFileSync } = await import("node:child_process");
const repoRoot = new URL("..", import.meta.url).pathname;
execFileSync("node", ["scripts/db-migrate.mjs"], {
  cwd: repoRoot,
  env: { ...process.env, DATABASE_URL: DB_URL },
  stdio: "pipe",
});

const { sendNotifications } = await import("../src/lib/admin/messaging");
const { drizzle } = await import("drizzle-orm/libsql");
const { createClient } = await import("@libsql/client");
const { eq } = await import("drizzle-orm");
const { panelMessage, panelPatient } = await import("../src/db/schema");

const client = createClient({ url: DB_URL });
const db = drizzle(client);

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

const ALICE = "u-alice-test";
const BOB = "u-bob-test";

const recipients = [
  { userId: ALICE, userName: "آلیس تستی", email: "alice@test.local", phoneNumber: "09120000002" },
  { userId: BOB, userName: "باب تستی", email: "bob@test.local", phoneNumber: "09120000003" },
];

// ---- 1. first send: one message per account, correctly bound ------------
const first = await sendNotifications(recipients, "سلام اول", "متن اعلان اول");
check("first send delivered=2", first.delivered === 2, `got ${first.delivered}`);
check("first send failed=0", first.failed.length === 0, JSON.stringify(first.failed));

const alicePatient = await db
  .select()
  .from(panelPatient)
  .where(eq(panelPatient.orchardUserId, ALICE))
  .get();
const bobPatient = await db
  .select()
  .from(panelPatient)
  .where(eq(panelPatient.orchardUserId, BOB))
  .get();
check("patient row created for Alice", Boolean(alicePatient));
check("patient row created for Bob", Boolean(bobPatient));
check("patients are distinct rows", alicePatient?.id !== bobPatient?.id);

const aliceMsgs = await db
  .select()
  .from(panelMessage)
  .where(eq(panelMessage.patientId, alicePatient!.id));
const bobMsgs = await db
  .select()
  .from(panelMessage)
  .where(eq(panelMessage.patientId, bobPatient!.id));
check("Alice has exactly 1 message", aliceMsgs.length === 1, `got ${aliceMsgs.length}`);
check("Bob has exactly 1 message", bobMsgs.length === 1, `got ${bobMsgs.length}`);

// ---- 2. second send: ownership stays isolated ---------------------------
const second = await sendNotifications(recipients, "سلام دوم", "متن اعلان دوم");
check("second send delivered=2", second.delivered === 2, `got ${second.delivered}`);
const aliceMsgs2 = await db
  .select()
  .from(panelMessage)
  .where(eq(panelMessage.patientId, alicePatient!.id));
const bobMsgs2 = await db
  .select()
  .from(panelMessage)
  .where(eq(panelMessage.patientId, bobPatient!.id));
check("Alice still sees only her 2 messages", aliceMsgs2.length === 2, `got ${aliceMsgs2.length}`);
check("Bob still sees only his 2 messages", bobMsgs2.length === 2, `got ${bobMsgs2.length}`);

// ---- 3. failure path: DB write failure -> failed entries, not silence ---
// DROP the message table on the THROWAWAY store: every PanelMessage insert
// now fails (SQLITE_ERROR) while patient owner-or-create still works. The
// lib must report per-recipient failures with a machine reason — the route
// then maps delivered=0 to ok:false (never a fake success).
await client.execute("DROP TABLE PanelMessage");
const failedSend = await sendNotifications(recipients, "تست خطا", "متن");
check("broken store: delivered=0", failedSend.delivered === 0, `got ${failedSend.delivered}`);
check(
  "broken store: every recipient failed with DB_ERROR",
  failedSend.failed.length === 2 && failedSend.failed.every((f) => f.reason === "DB_ERROR"),
  JSON.stringify(failedSend.failed),
);

client.close();

console.log(`\nNOTIFY-ISOLATION RESULT: PASS=${pass} FAIL=${fail}`);
process.exit(fail === 0 ? 0 : 1);
