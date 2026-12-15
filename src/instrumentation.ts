/**
 * Next.js instrumentation hook (server side).
 *
 * Development-phase log capture entry point. Node-only APIs (process.on,
 * console patching) live in a dedicated module that is imported dynamically
 * ONLY when the runtime is Node.js — the officially recommended pattern that
 * keeps the Edge bundle free of Node APIs.
 *
 * Turn the whole thing off with DISABLE_DEV_LOGGING=1 (e.g. when the clinic
 * goes live).
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DISABLE_DEV_LOGGING === "1") return;

  await import("@/lib/dev/server-capture");
}
