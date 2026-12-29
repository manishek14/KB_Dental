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

  // 2026-12-29: start.sh reassembles the runtime into /tmp/orchard-runtime
  // (tmpfs) — the old $DATA_DIR/orchard-runtime path only exists on legacy
  // instances. Report BOTH locations plus the raw DATA_DIR value so a
  // failed boot can be localized without guessing.
  const runtimeDir =
    process.env.ORCHARD_RUNTIME_DIR || "/tmp/orchard-runtime";
  // ICU reassembly target (2026-12-29): $DATA_DIR/orchard-icu (disk) with
  // the legacy tmpfs location as fallback.
  const icuDir =
    process.env.ORCHARD_ICU_DIR || `${runtimeDir}/icu`;

  let logTail = "";
  let logHead = "";
  try {
    const log = await fs.readFile(`${dataDir}/orchard.log`, "utf8");
    logHead = log.slice(0, 2500);
    logTail = log.slice(-4000);
  } catch {
    logHead = "(no orchard.log)";
  }

  async function dirList(p: string): Promise<string> {
    try {
      const entries = await fs.readdir(p, { withFileTypes: true });
      const out: string[] = [];
      for (const e of entries.slice(0, 40)) {
        if (e.isFile()) {
          try {
            const st = await fs.stat(`${p}/${e.name}`);
            out.push(`${e.name} (${st.size}b)`);
          } catch {
            out.push(e.name);
          }
        } else {
          out.push(`${e.name}/`);
        }
      }
      return out.join("\n");
    } catch (e) {
      return `(no ${p}: ${String(e).slice(0, 80)})`;
    }
  }

  async function stat(p: string): Promise<string> {
    try {
      const st = await fs.stat(p);
      return `present size=${st.size}`;
    } catch {
      return "missing";
    }
  }

  const exeState = await stat(`${runtimeDir}/Banafsheh.Web`);
  const icuFiles = await dirList(icuDir);
  const soState = await stat(`${runtimeDir}/libe_sqlite3.so`);
  const dataDirList = await dirList(dataDir);
  const tmpRuntimeList = await dirList(runtimeDir);

  let mem = "(unknown)";
  let disk = "(unknown)";
  try {
    mem = (await fs.readFile("/proc/meminfo", "utf8"))
      .split("\n")
      .filter((l) => /^MemTotal|^MemAvailable|^MemFree/.test(l))
      .join(" | ");
  } catch {}
  try {
    disk = await fs.readFile("/proc/mounts", "utf8").then((m) =>
      m
        .split("\n")
        .filter((l) => / \/data | \/ | tmpfs .* \/tmp /.test(` ${l} `) || /\/data|\/tmp/.test(l.split(" ")[1] ?? ""))
        .slice(0, 6)
        .join("\n")
    );
  } catch {}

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

  return NextResponse.json({
    ok: true,
    exeState,
    sqliteSo: soState,
    icuFiles,
    orchardHttp,
    orchardBase: process.env.ORCHARD_BASE_URL || null,
    dataDir,
    dataDirList,
    runtimeDir,
    icuDir,
    tmpRuntimeList,
    mem,
    disk,
    logHead,
    logTail,
  });
}
