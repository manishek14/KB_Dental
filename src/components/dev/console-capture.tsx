"use client";

import { useEffect } from "react";

/**
 * Development-phase browser console capture.
 *
 * Forwards console.error / console.warn, window.onerror and
 * unhandledrejection events to POST /api/dev/logs so the /logging route
 * can show frontend errors next to backend ones.
 */

function serializeArg(arg: unknown): string {
  if (typeof arg === "string") return arg;
  if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

/**
 * Known-benign dev noise we must NOT surface as errors in /logging:
 * next-themes renders its flash-prevention <script> inside the provider,
 * which React 19 dev-mode flags with this warning on every hydration.
 * Theme switching works (verified in-browser); the warning is purely
 * informational from a third-party library and would otherwise drown
 * real issues in the log viewer.
 */
const BENIGN_PATTERNS: RegExp[] = [
  /Encountered a script tag while rendering React component/i,
];

const isBenign = (message: string) =>
  BENIGN_PATTERNS.some((re) => re.test(message));

export function DevConsoleCapture() {
  useEffect(() => {
    const g = window as typeof window & {
      __banafshehConsoleCaptureInstalled?: boolean;
    };
    if (g.__banafshehConsoleCaptureInstalled) return;
    g.__banafshehConsoleCaptureInstalled = true;

    const post = (payload: {
      level: "error" | "warning";
      source: "frontend";
      message: string;
      stack?: string;
    }) => {
      // Never report our own transport failures back (would loop).
      fetch("/api/dev/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {
        /* silent — transport errors must not recurse */
      });
    };

    const formatArgs = (args: unknown[]): string =>
      args.map(serializeArg).join(" ").slice(0, 2000);

    const originalError = console.error.bind(console);
    const originalWarn = console.warn.bind(console);

    console.error = (...args: unknown[]) => {
      const message = formatArgs(args);
      if (!isBenign(message)) {
        post({
          level: "error",
          source: "frontend",
          message,
          stack: args.find((a): a is Error => a instanceof Error)?.stack,
        });
      }
      originalError(...args);
    };

    console.warn = (...args: unknown[]) => {
      post({ level: "warning", source: "frontend", message: formatArgs(args) });
      originalWarn(...args);
    };

    const onError = (event: ErrorEvent) => {
      post({
        level: "error",
        source: "frontend",
        message: `window.onerror: ${event.message} (${event.filename}:${event.lineno})`,
        stack: event.error instanceof Error ? event.error.stack : undefined,
      });
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      post({
        level: "error",
        source: "frontend",
        message: `unhandledrejection: ${
          reason instanceof Error
            ? `${reason.name}: ${reason.message}`
            : String(reason)
        }`,
        stack: reason instanceof Error ? reason.stack : undefined,
      });
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      console.error = originalError;
      console.warn = originalWarn;
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      g.__banafshehConsoleCaptureInstalled = false;
    };
  }, []);

  return null;
}
