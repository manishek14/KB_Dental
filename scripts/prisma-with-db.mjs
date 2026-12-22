#!/usr/bin/env node
/**
 * Shared launcher for Prisma CLI commands (db push / migrate dev / migrate
 * reset / studio ...).
 *
 *   node scripts/prisma-with-db.mjs db push
 *   node scripts/prisma-with-db.mjs migrate dev
 *
 * WHY: Prisma resolves RELATIVE `file:` URLs against the schema directory
 * (prisma/db/...), while the app runtime resolves them against the process
 * CWD (db/...). A relative DATABASE_URL therefore produced TWO different
 * databases on a fresh clone — the seeded one invisible to the app and
 * "Error code 14: Unable to open the database file" in builds.
 *
 * This launcher computes the same ABSOLUTE repo-root-anchored URL that
 * src/lib/db.ts computes for the runtime, then hands it to the real Prisma
 * CLI. Cross-platform (Windows PowerShell / Linux / macOS), no bash needed.
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";

// Repo root, derived from THIS FILE's location (P2 fix: NOT process.cwd()).
// The launcher must reach the same database no matter which directory it is
// invoked from (repo root, scripts/, a CI workspace root, a scheduler cron
// dir …). Anchoring to the file location makes `file:` URLs deterministic.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Prisma CLI normally loads .env, but this launcher must read it before it
// can normalize DATABASE_URL for the child process.
const envPath = path.join(repoRoot, ".env");
if (!process.env.DATABASE_URL && existsSync(envPath)) {
  loadEnvFile(envPath);
}

function resolvedDatabaseUrl() {
  const raw = process.env.DATABASE_URL || "";
  if (!raw.startsWith("file:")) return raw;
  const filePath = raw.slice("file:".length);
  if (path.isAbsolute(filePath)) return raw;
  // Relative file: URLs are anchored to the REPO ROOT — the same anchor
  // src/lib/db.ts uses for the runtime client — so `file:./db/custom.db`
  // resolves identically from any working directory.
  return `file:${path.resolve(repoRoot, filePath)}`;
}

const prismaCli = path.join(repoRoot, "node_modules", "prisma", "build", "index.js");
if (!existsSync(prismaCli)) {
  console.error(
    "ERROR: prisma CLI not found at node_modules/prisma/build/index.js — run `pnpm install` first."
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const result = spawnSync(process.execPath, [prismaCli, ...args], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: resolvedDatabaseUrl() },
});

process.exit(result.status ?? 1);
