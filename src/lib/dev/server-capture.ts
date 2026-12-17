/**
 * Node.js-only server log capture (imported exclusively from
 * src/instrumentation.ts when NEXT_RUNTIME === "nodejs").
 *
 * Patches console.error / console.warn and hooks uncaughtException /
 * unhandledRejection so every backend error and warning lands in the dev log
 * ring buffer shown at /{locale}/logging.
 *
 * Installation is guarded (idempotent across dev hot-reloads).
 */

import { pushDevLog } from "@/lib/dev/log-store";

/**
 * Known-benign dev noise filtered out of /logging (mirrors the browser
 * capture list): next-themes' flash-prevention <script> triggers React 19's
 * "script tag while rendering" warning on every page — relayed by Next 16
 * from the browser console with a [browser] prefix, so the server capture
 * would otherwise record it three times per page load.
 */
const BENIGN_PATTERNS: RegExp[] = [
  /Encountered a script tag while rendering React component/i,
];

const isBenign = (message: string) =>
  BENIGN_PATTERNS.some((re) => re.test(message));

function installServerLogCapture(): void {
  const g = globalThis as typeof globalThis & {
    __banafshehServerLogCaptureInstalled?: boolean;
  };
  if (g.__banafshehServerLogCaptureInstalled) return;
  g.__banafshehServerLogCaptureInstalled = true;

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
    const message = formatArgs(args);
    if (!isBenign(message)) {
      pushDevLog({
        level: "error",
        source: "backend",
        message,
        stack: firstErrorStack(args),
      });
    }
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

installServerLogCapture();
