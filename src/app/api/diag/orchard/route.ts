import { NextResponse } from "next/server";

/**
 * Orchard runtime diagnostic (2026-12-14 deployment debugging).
 *
 * DISABLED unless the start script exports ORCHARD_DIAG=1 — a deployment
 * can enable it temporarily to inspect why the in-container backend did not
 * come up (no runtime container logs are exposed by the platform API).
 * It reports: the reassembled executable state, a loopback probe of the
 * clinic API, and the tail of the backend log. The log contains no
 * credentials (the admin password is never echoed — see start.sh).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.ORCHARD_DIAG !== "1") {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  const dataDir = process.env.DATA_DIR || `${process.cwd()}/data`;
  const fs = await import("fs/promises");

  let logTail = "";
  let logHead = "";
  try {
    const log = await fs.readFile(`${dataDir}/orchard.log`, "utf8");
    logHead = log.slice(0, 2500);
    logTail = log.slice(-2500);
  } catch {
    logHead = "(no orchard.log)";
  }

  let exeState = "missing";
  try {
    const st = await fs.stat(`${dataDir}/orchard-runtime/Banafsheh.Web`);
    exeState = `present size=${st.size}`;
  } catch {
    exeState = "missing";
  }

  let icuFiles = "";
  try {
    icuFiles = (await fs.readdir(`${dataDir}/orchard-runtime/icu`)).sort().join(",");
  } catch {
    icuFiles = "(no icu dir)";
  }

  let soState = "missing";
  try {
    await fs.stat(`${dataDir}/orchard-runtime/libe_sqlite3.so`);
    soState = "present";
  } catch {
    soState = "missing";
  }

  const returned: Record<string, unknown> = {};
  let orchardHttp = "unreachable";
  try {
    const base = (process.env.ORCHARD_BASE_URL || "http://127.0.0.1:3005/orchard").replace(
      /\/orchard\/?$/,
      "",
    );
    const r = await fetch(`${base}/orchard/api/clinic/services`, {
      signal: AbortSignal.timeout(5000),
    });
    orchardHttp = `HTTP ${r.status}`;
  } catch (e) {
    orchardHttp = `error: ${String(e).slice(0, 120)}`;
  }

  try {
    const { debugFindCompletedVisit } = await import("@/lib/orchard");
    const trace = await debugFindCompletedVisit("09120000099");
    Object.assign(returned, trace);
  } catch (e) {
    returned.probeThrew = String(e).slice(0, 160);
  }

  return NextResponse.json({
    ok: true,
    ...returned,
    exeState,
    sqliteSo: soState,
    icuFiles,
    orchardHttp,
    orchardBase: process.env.ORCHARD_BASE_URL || null,
    dataDir,
    logHead,
    logTail,
  });
}
