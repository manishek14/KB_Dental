/**
 * Next.js instrumentation hook (server side).
 *
 * Development-phase only: patches `console.error` / `console.warn` and hooks
 * `uncaughtException` / `unhandledRejection` so every backend error and
 * warning lands in the dev log ring buffer shown at /logging.
 *
 * Production: register() returns immediately — zero behavior change.
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV === "production") return;

  const g = globalThis as typeof globalThis & {
    __banafshehServerLogCaptureInstalled?: boolean;
  };
  if (g.__banafshehServerLogCaptureInstalled) return;
  g.__banafshehServerLogCaptureInstalled = true;

  const { pushDevLog } = await import("@/lib/dev/log-store");

  const formatArgs = (args: unknown[]): string =>
    args
      .map((arg) => {
        if (typeof arg === "string") return arg;
        if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
        try {
          return JSON.stringify(arg);
        } catch {
          return String(arg);
        }
      })
      .join(" ");

  const firstErrorStack = (args: unknown[]): string | undefined => {
    for (const arg of args) {
      if (arg instanceof Error && arg.stack) return arg.stack;
    }
    return undefined;
  };

  const originalError = console.error.bind(console);
  const originalWarn = console.warn.bind(console);

  console.error = (...args: unknown[]) => {
    pushDevLog({
      level: "error",
      source: "backend",
      message: formatArgs(args),
      stack: firstErrorStack(args),
    });
    originalError(...args);
  };

  console.warn = (...args: unknown[]) => {
    pushDevLog({
      level: "warning",
      source: "backend",
      message: formatArgs(args),
    });
    originalWarn(...args);
  };

  process.on("uncaughtException", (err: Error) => {
    pushDevLog({
      level: "error",
      source: "backend",
      message: `uncaughtException: ${err.message}`,
      stack: err.stack,
    });
  });

  process.on("unhandledRejection", (reason: unknown) => {
    const message =
      reason instanceof Error
        ? `unhandledRejection: ${reason.name}: ${reason.message}`
        : `unhandledRejection: ${String(reason)}`;
    pushDevLog({
      level: "error",
      source: "backend",
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  });
}
