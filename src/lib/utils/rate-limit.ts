/**
 * Minimal in-memory fixed-window rate limiter.
 *
 * Good enough for the public contact form (the only unauthenticated write
 * endpoint) in a single-process deployment: limits spam per client IP and
 * per submitted phone number without external infrastructure.
 */

interface FixedWindow {
  count: number;
  resetAtMs: number;
}

const windows = new Map<string, FixedWindow>();

/** Periodically drop expired entries so the map cannot grow unbounded. */
const CLEANUP_INTERVAL_MS = 10 * 60_000;
let lastCleanupAtMs = Date.now();

function cleanup(nowMs: number): void {
  if (nowMs - lastCleanupAtMs < CLEANUP_INTERVAL_MS) return;
  lastCleanupAtMs = nowMs;
  for (const [key, window] of windows) {
    if (window.resetAtMs <= nowMs) windows.delete(key);
  }
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Allow at most `limit` events per `windowMs` for each distinct key.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const nowMs = Date.now();
  cleanup(nowMs);

  const existing = windows.get(key);
  if (!existing || existing.resetAtMs <= nowMs) {
    windows.set(key, { count: 1, resetAtMs: nowMs + windowMs });
    return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) };
}

/** Best-effort client IP from proxy headers. */
export function clientIpFrom(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
