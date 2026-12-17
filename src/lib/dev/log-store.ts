/**
 * Development-phase log store (ring buffer).
 *
 * Collects backend (Node.js console / process) and frontend (browser console
 * forwarded through POST /api/dev/logs) log entries so the dev-only /logging
 * route can show every error and warning in one place.
 *
 * Hard rules:
 * - Production is a no-op (every entry point checks `isDevPhase`).
 * - Entries live in `globalThis` so dev hot-reload keeps the buffer.
 * - Bounded at MAX_ENTRIES; oldest entries are dropped first.
 * - No secrets are stored: message/stack strings are truncated.
 */

export type DevLogLevel = "error" | "warning" | "info";
export type DevLogSource = "backend" | "frontend";

export interface DevLogEntry {
  id: number;
  ts: number;
  level: DevLogLevel;
  source: DevLogSource;
  message: string;
  stack?: string;
}

const MAX_ENTRIES = 500;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_STACK_LENGTH = 4000;

interface DevLogStoreShape {
  seq: number;
  entries: DevLogEntry[];
}

const globalRef = globalThis as typeof globalThis & {
  __banafshehDevLogStore?: DevLogStoreShape;
};

function store(): DevLogStoreShape {
  if (!globalRef.__banafshehDevLogStore) {
    globalRef.__banafshehDevLogStore = { seq: 0, entries: [] };
  }
  return globalRef.__banafshehDevLogStore;
}

/**
 * Logging gate. Enabled during the development phase of the clinic (which
 * includes the deployed preview the owner tests); turn off with
 * DISABLE_DEV_LOGGING=1. Production hosts default to CLOSED (the owner asked
 * for the dev tool to stop sitting wide open) and can opt in explicitly with
 * ENABLE_DEV_LOGGING=1 on the environment.
 */
export function isDevPhase(): boolean {
  // The log viewer is a DEVELOPMENT tool and must not sit wide open on the
  // production host (it exposes internal error surfaces). Default policy:
  //   - disabled in production unless ENABLE_DEV_LOGGING=1 is explicitly set
  //   - enabled in development/sandbox
  //   - DISABLE_DEV_LOGGING=1 always wins (hard off everywhere)
  if (process.env.DISABLE_DEV_LOGGING === "1") return false;
  if (process.env.NODE_ENV === "production") {
    return process.env.ENABLE_DEV_LOGGING === "1";
  }
  return true;
}

export function pushDevLog(input: {
  level: DevLogLevel;
  source: DevLogSource;
  message: string;
  stack?: string;
  meta?: string;
}): DevLogEntry | null {
  if (!isDevPhase()) return null;

  const message = [input.message, input.meta]
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join(" | ")
    .slice(0, MAX_MESSAGE_LENGTH);

  const s = store();
  s.seq += 1;
  const entry: DevLogEntry = {
    id: s.seq,
    ts: Date.now(),
    level: input.level,
    source: input.source,
    message,
    stack: input.stack?.slice(0, MAX_STACK_LENGTH),
  };

  s.entries.push(entry);
  if (s.entries.length > MAX_ENTRIES) {
    s.entries.splice(0, s.entries.length - MAX_ENTRIES);
  }
  return entry;
}

export interface DevLogFilter {
  levels?: readonly string[];
  sources?: readonly string[];
  q?: string;
  limit?: number;
}

export function getDevLogs(filter: DevLogFilter = {}): DevLogEntry[] {
  if (!isDevPhase()) return [];
  const s = store();

  let entries = s.entries;
  if (filter.levels && filter.levels.length > 0) {
    const levels = new Set(filter.levels);
    entries = entries.filter((e) => levels.has(e.level));
  }
  if (filter.sources && filter.sources.length > 0) {
    const sources = new Set(filter.sources);
    entries = entries.filter((e) => sources.has(e.source));
  }
  const q = filter.q?.trim().toLowerCase();
  if (q) {
    entries = entries.filter(
      (e) =>
        e.message.toLowerCase().includes(q) ||
        e.stack?.toLowerCase().includes(q),
    );
  }

  const limit =
    typeof filter.limit === "number" && Number.isFinite(filter.limit) && filter.limit > 0
      ? Math.min(Math.floor(filter.limit), MAX_ENTRIES)
      : 200;
  return entries.slice(-limit);
}

export function clearDevLogs(): number {
  if (!isDevPhase()) return 0;
  const s = store();
  const removed = s.entries.length;
  s.entries = [];
  return removed;
}
