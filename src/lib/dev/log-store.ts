/**
 * Development-phase log store (ring buffer).
 *
 * Collects backend (Node.js console / process) and frontend (browser console
 * forwarded through POST /api/dev/logs) log entries so the dev-only /logging
 * route can show every error and warning in one place.
 *
 * Hard rules:
 * - Capture (pushDevLog) is always on unless DISABLE_DEV_LOGGING=1 — the
 *   buffer is private (in-memory, never readable without viewer access),
 *   so live error/warning capture can feed the owner's /logging page.
 * - Viewer access is enforced by the consumers (page + /api/dev/logs route):
 *   development always, production only for authenticated admins or when
 *   ENABLE_DEV_LOGGING=1 is set on the host.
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
 * Development-phase signal (true outside production builds). Used by the
 * viewer access policy: development hosts keep the tool open; production
 * hosts require an authenticated admin (see requireAdminUser) or an
 * explicit ENABLE_DEV_LOGGING=1 on the environment.
 * DISABLE_DEV_LOGGING=1 always wins (hard off everywhere).
 */
export function isDevPhase(): boolean {
  if (process.env.DISABLE_DEV_LOGGING === "1") return false;
  return process.env.NODE_ENV !== "production";
}

/**
 * Whether the owner-safe production gate is explicitly opened from the host
 * environment (ENABLE_DEV_LOGGING=1). Never true when hard-disabled.
 */
export function isViewerEnvUnlocked(): boolean {
  if (process.env.DISABLE_DEV_LOGGING === "1") return false;
  return process.env.ENABLE_DEV_LOGGING === "1";
}

/**
 * Capture gate: errors and warnings flow into the (private) ring buffer
 * whenever logging is not hard-disabled, so the owner's live /logging page
 * always has a stream to read. This gate does NOT expose anything by
 * itself — reading requires viewer access enforced in the route/page.
 */
export function isCaptureEnabled(): boolean {
  return process.env.DISABLE_DEV_LOGGING !== "1";
}

export function pushDevLog(input: {
  level: DevLogLevel;
  source: DevLogSource;
  message: string;
  stack?: string;
  meta?: string;
}): DevLogEntry | null {
  if (!isCaptureEnabled()) return null;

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

/**
 * Read the buffer. NOTE: access control (dev open / prod admin-only) lives
 * in the consumers — /api/dev/logs route and the /logging page.
 */
export function getDevLogs(filter: DevLogFilter = {}): DevLogEntry[] {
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

/**
 * Clear the buffer (owner action from the viewer). Access control lives in
 * the /api/dev/logs route.
 */
export function clearDevLogs(): number {
  const s = store();
  const removed = s.entries.length;
  s.entries = [];
  return removed;
}
