#!/usr/bin/env node
/**
 * Copies static assets into the Next.js standalone output after `next build`.
 *
 * Cross-platform replacement for the previous Unix-only pipeline
 *   `next build && cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/`
 * (cp does not exist on Windows PowerShell; this script works everywhere and
 * supports `pnpm build`, `npm run build` and `bun run build` alike).
 */

import { cpSync, existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const standalone = path.join(root, ".next", "standalone");

if (!existsSync(standalone)) {
  // `next build` with output: "standalone" always emits it; a missing folder
  // means the build itself failed — surface a clear error.
  console.error(
    "ERROR: .next/standalone not found — did `next build` succeed with output:'standalone'?"
  );
  process.exit(1);
}

const jobs = [
  {
    from: path.join(root, ".next", "static"),
    to: path.join(standalone, ".next", "static"),
    label: "static assets",
  },
  {
    from: path.join(root, "public"),
    to: path.join(standalone, "public"),
    label: "public files",
  },
  {
    // Task 0 (Prisma → Drizzle): the boot hook (src/lib/db-boot.ts) applies
    // pending migrations from this folder; the standalone server needs it.
    from: path.join(root, "drizzle"),
    to: path.join(standalone, "drizzle"),
    label: "drizzle migrations",
  },
];

for (const job of jobs) {
  if (!existsSync(job.from)) {
    console.warn(`WARN: ${job.label} source missing (${job.from}) — skipped.`);
    continue;
  }
  cpSync(job.from, job.to, { recursive: true });
  console.log(`copied ${job.label} -> ${path.relative(root, job.to)}`);
}

console.log("standalone output is ready: node .next/standalone/server.js");
