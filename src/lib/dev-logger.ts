/**
 * Development-only log bus (ring buffer) for the /logging viewer.
 *
 * Every log entry — backend (Next.js server console + instrumentation hooks)
 * and frontend (browser console forwarded over POST /api/dev/logs) — is kept
 * in a bounded in-memory ring so the developer can inspect errors and
 * warnings from ONE page without SSH-ing into log files.
 *
 * Production safety: the module itself is inert; every consumer (the
 * instrumentation hook, the /api/dev/logs route, the client capture bridge)
 * is gated on NODE_ENV === "development", so nothing is collected or served
 * in production builds.
 */

export type DevLogLevel = "debug" | "info" | "warn" | "error";
export type DevLogSource = "backend" | "frontend";

export interface DevLogEntry {
  id: number;
  /** ISO timestamp of ingestion. */
  ts: string;
  level: DevLogLevel;
  source: DevLogSource;
  message: string;
  meta?: Record<string, unknown> | null;
}

interface DevLogStore {
  seq: number;
  ring: DevLogEntry[];
}

const MAX_ENTRIES = 1000;

const globalStore = globalThis as typeof globalThis & {
  __banafshehDevLogs?: DevLogStore;
};

function store(): DevLogStore {
  if (!globalStore.__banafshehDevLogs) {
    globalStore.__banafshehDevLogs = { seq: 0, ring: [] };
  }
  return globalStore.__banafshehDevLogs;
}

const DEV_LOG_LEVELS: readonly DevLogLevel[] = [
  "debug",
  "info",
  "warn",
  "error",
];

export function isDevLogLevel(value: unknown): value is DevLogLevel {
  return (
    typeof value === "string" &&
    (DEV_LOG_LEVELS as readonly string[]).includes(value)
  );
}

/** Safe stringify for arbitrary values (circular-safe, bounded). */
function safeStringify(value: unknown, maxDepth = 4): string {
  const seen = new WeakSet<object>();
  const attempt = (input: unknown, depth: number): unknown => {
    if (input === null || typeof input !== "object") {
      if (typeof input === "string") return input.slice(0, 2000);
      return input;
    }
    if (seen.has(input)) return "[Circular]";
    if (depth <= 0) return "[Truncated]";
    seen.add(input);
    if (input instanceof Error) {
      return {
        name: input.name,
        message: input.message,
        stack: input.stack?.split("\n").slice(0, 6).join("\n"),
      };
    }
    if (Array.isArray(input)) {
      return input.slice(0, 20).map((item) => attempt(item, depth - 1));
    }
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      out[key] = attempt(val, depth - 1);
    }
    return out;
  };
  try {
    return JSON.stringify(attempt(value, maxDepth)) ?? String(value);
  } catch {
    return String(value);
  }
}

/** Flatten console-style args into a message + meta pair. */
export function formatConsoleArgs(args: unknown[]): {
  message: string;
  meta: Record<string, unknown>;
} {
  const parts: string[] = [];
  const meta: Record<string, unknown> = {};

  args.forEach((arg, index) => {
    if (typeof arg === "string") {
      parts.push(arg);
      if (/^[\w.\/-]+:\d+:\d+$/.test(arg.trim())) {
        meta.location = arg.trim();
      }
      return;
    }
    if (arg instanceof Error) {
      parts.push(`${arg.name}: ${arg.message}`);
      if (arg.stack) {
        meta.stack = arg.stack.split("\n").slice(0, 8).join("\n");
      }
      return;
    }
    if (arg !== undefined && arg !== null) {
      const rendered = safeStringify(arg);
      if (rendered.length <= 400) {
        parts.push(rendered);
      } else {
        parts.push(`[object arg#${index}]`);
        meta[`arg${index}`] = arg;
      }
      return;
    }
  });

  return { message: parts.join(" ").slice(0, 4000), meta };
}

export interface PushDevLogInput {
  level: DevLogLevel;
  source: DevLogSource;
  message: string;
  meta?: Record<string, unknown> | null;
}

export function pushDevLog(input: PushDevLogInput): DevLogEntry {
  const s = store();
  s.seq += 1;
  const entry: DevLogEntry = {
    id: s.seq,
    ts: new Date().toISOString(),
    level: input.level,
    source: input.source,
    message: input.message.slice(0, 8000),
    meta: input.meta && Object.keys(input.meta).length > 0 ? input.meta : null,
  };
  s.ring.push(entry);
  if (s.ring.length > MAX_ENTRIES) {
    s.ring.splice(0, s.ring.length - MAX_ENTRIES);
  }
  return entry;
}

export interface GetDevLogsOptions {
  /** Defaults to ALL levels when omitted/empty. */
  levels?: DevLogLevel[];
  source?: DevLogSource | "all";
  /** Case-insensitive substring filter over the message. */
  q?: string;
  /** Max entries returned (newest first). */
  limit?: number;
}

export function getDevLogs(options: GetDevLogsOptions = {}): DevLogEntry[] {
  const s = store();
  const levels =
    options.levels && options.levels.length > 0
      ? new Set<DevLogLevel>(options.levels)
      : null;
  const source =
    options.source && options.source !== "all" ? options.source : null;
  const q = options.q?.trim().toLowerCase();
  const limit = Math.max(1, Math.min(options.limit ?? 200, MAX_ENTRIES));

  const matched = s.ring.filter((entry) => {
    if (levels && !levels.has(entry.level)) return false;
    if (source && entry.source !== source) return false;
    if (q && !entry.message.toLowerCase().includes(q)) return false;
    return true;
  });

  return matched.slice(-limit).reverse();
}

export function clearDevLogs(): void {
  const s = store();
  s.ring.length = 0;
}

export function devLogCount(): number {
  return store().ring.length;
}
