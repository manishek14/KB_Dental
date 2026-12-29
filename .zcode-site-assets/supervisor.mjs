#!/usr/bin/env node
/**
 * Banafsheh cloud supervisor (2026-12-15).
 *
 * WHY THIS EXISTS: the cloud function sandbox kills every ORPHANED process.
 * The previous start.sh spawned Orchard Core (and watchdog subshells) in the
 * background and then `exec node server.js` — the exec orphaned them all and
 * the runtime reaped them SILENTLY (SIGKILL, zero log output): orchard.log
 * stayed empty, the loopback probe failed, and every clinic route degraded
 * to CLINIC_UNAVAILABLE while the site itself stayed healthy.
 *
 * FIX: this supervisor IS the main supervised process. Both servers are its
 * direct children (PPID = main PID), which the sandbox does not reap:
 *   - Orchard Core (single-file self-contained backend, 127.0.0.1:3005)
 *   - Next.js standalone server (0.0.0.0:$PORT, foreground traffic)
 * The supervisor stays in the foreground, relaunches Orchard on ANY exit
 * (crash, OOM kill, silent death) with capped backoff, logs every transition
 * to $ORCHARD_LOG, and propagates Next's exit code as its own so the platform
 * sees a real container exit when the web server dies.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || process.cwd();
const ORCHARD_RUNTIME =
  process.env.ORCHARD_RUNTIME_DIR || path.join(DATA_DIR, "orchard-runtime");
const ORCHARD_CONTENT =
  process.env.ORCHARD_CONTENT_DIR || path.join(DATA_DIR, "orchard-content");
const ORCHARD_LOG =
  process.env.ORCHARD_LOG || path.join(DATA_DIR, "orchard.log");
const EXE = path.join(ORCHARD_RUNTIME, "Banafsheh.Web");
const PORT = process.env.PORT || "3000";

const ORCHARD_MAX_RELAUNCH = Number(process.env.ORCHARD_MAX_RELAUNCH || 5);
const ORCHARD_RELAUNCH_DELAY_MS = Number(
  process.env.ORCHARD_RELAUNCH_DELAY_MS || 10000
);

function log(line) {
  const stamp = new Date().toISOString();
  const msg = `[supervisor ${stamp}] ${line}`;
  try {
    fs.appendFileSync(ORCHARD_LOG, msg + "\n");
  } catch {}
  console.log(msg);
}

let orchardChild = null;
let orchardLaunches = 0;
let shuttingDown = false;

function launchOrchard() {
  if (!fs.existsSync(EXE)) {
    log(`orchard exe missing at ${EXE} — clinic features degrade (Next stays up)`);
    return;
  }
  orchardLaunches += 1;
  log(`launching orchard (attempt ${orchardLaunches})`);
  // ICU lives wherever start.sh reassembled it: $DATA_DIR/orchard-icu (disk,
  // 2026-12-29 — the /tmp tmpfs cannot hold exe + ICU together) with the
  // runtime's own icu/ dir as a legacy fallback.
  const ld = [
    process.env.ORCHARD_ICU_DIR || "",
    path.join(ORCHARD_RUNTIME, "icu"),
  ]
    .filter(Boolean)
    .join(":");
  const child = spawn(EXE, ["--contentRoot", ORCHARD_CONTENT], {
    cwd: ORCHARD_CONTENT,
    env: {
      ...process.env,
      LD_LIBRARY_PATH: ld + (process.env.LD_LIBRARY_PATH ? ":" + process.env.LD_LIBRARY_PATH : ""),
    },
    stdio: ["ignore", fs.openSync(ORCHARD_LOG, "a"), fs.openSync(ORCHARD_LOG, "a")],
  });
  orchardChild = child;
  child.on("exit", (code, signal) => {
    orchardChild = null;
    if (shuttingDown) return;
    log(`orchard exited code=${code} signal=${signal} after launch ${orchardLaunches}`);
    if (orchardLaunches < ORCHARD_MAX_RELAUNCH) {
      const delay = ORCHARD_RELAUNCH_DELAY_MS * orchardLaunches;
      log(`relaunching orchard in ${delay}ms (${orchardLaunches}/${ORCHARD_MAX_RELAUNCH})`);
      setTimeout(() => {
        if (!shuttingDown) launchOrchard();
      }, delay);
    } else {
      log("orchard relaunch budget exhausted — continuing with Next only");
    }
  });
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log(`received ${signal} — stopping children`);
  for (const c of [orchardChild, nextChild].filter(Boolean)) {
    try {
      c.kill("SIGTERM");
    } catch {}
  }
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

log(`supervisor start: data=${DATA_DIR} orchard=${ORCHARD_RUNTIME} port=${PORT}`);
launchOrchard();

const nextChild = spawn(process.execPath, ["server.js"], {
  stdio: "inherit",
  env: process.env,
});
log(`next server spawned pid=${nextChild.pid}`);

nextChild.on("exit", (code, signal) => {
  shuttingDown = true;
  log(`next exited code=${code} signal=${signal} — container exits`);
  if (orchardChild) {
    try {
      orchardChild.kill("SIGKILL");
    } catch {}
  }
  process.exit(code === null ? 1 : code);
});
