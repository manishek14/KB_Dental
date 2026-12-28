#!/usr/bin/env node
/**
 * Apply PENDING Drizzle migrations (Task 0 — Prisma → Drizzle).
 *
 *   node scripts/db-migrate.mjs            # apply pending only
 *   node scripts/db-migrate.mjs --check    # report, apply nothing
 *
 * BEHAVIOUR CONTRACT (owner requirement — no more recreate-on-deploy):
 *   - Reads drizzle/meta/_journal.json and applies only migrations NOT yet
 *     recorded in the __drizzle_migrations table (the drizzle migrator's
 *     journal). Second boot = no-op.
 *   - NEVER recreates, resets or wipes the database. Every migration in
 *     this repo is additive (CREATE ... IF NOT EXISTS / ADD COLUMN guards).
 *   - The same routine runs automatically on server boot via
 *     src/instrumentation.ts, so deploys self-migrate without a manual step.
 *
 * SAFE LOCAL COMMAND (documented in MIGRATION.md):
 *   pnpm run db:backup && pnpm run db:migrate
 * (db:migrate = db-backup && this script.)
 */

import path from "node:path";
import process from "node:process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");

// Load .env for DATABASE_URL (same convention as scripts/prisma-with-db.mjs).
if (!process.env.DATABASE_URL) {
  try {
    const { readFileSync } = await import("node:fs");
    const envPath = path.join(repoRoot, ".env");
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (match && !process.env[match[1]]) {
        let value = match[2].trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        process.env[match[1]] = value;
      }
    }
  } catch {
    // No .env — fall back to the documented default below.
  }
}

// Normalize relative file: URLs to repo-root-anchored absolute ones (the
// exact contract src/lib/db.ts uses for the runtime).
let dbUrl = process.env.DATABASE_URL || "file:./db/custom.db";
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(repoRoot, dbUrl.slice(5))}`;
}
process.env.DATABASE_URL = dbUrl;

// Fresh-clone bootstrap guard: db/ is git-ignored, so on a pristine checkout
// (CI placeholder included) the parent directory does not exist and the open
// below dies with SQLITE_CANTOPEN(14). CREATE-ONLY — never touches an
// existing database file.
if (dbUrl.startsWith("file:")) {
  const parent = path.dirname(dbUrl.slice("file:".length));
  if (path.isAbsolute(parent) && parent !== "/") {
    mkdirSync(parent, { recursive: true });
  }
}

const { createClient } = await import("@libsql/client");
const { drizzle } = await import("drizzle-orm/libsql");
const { migrate } = await import("drizzle-orm/libsql/migrator");

const client = createClient({ url: dbUrl });
const db = drizzle(client);

if (checkOnly) {
  const pending = await client.execute(
    "SELECT COUNT(*) AS c FROM __drizzle_migrations"
  ).catch(() => null);
  console.log(
    pending
      ? `migrations applied so far: ${pending.rows[0].c} (check mode — nothing applied)`
      : "no migrations journal present yet (fresh database)"
  );
  client.close();
  process.exit(0);
}

try {
  await migrate(db, {
    migrationsFolder: path.join(repoRoot, "drizzle"),
  });
  console.log(`[db-migrate] pending migrations applied (url=${dbUrl})`);
} catch (error) {
  console.error("[db-migrate] FAILED — database left untouched:", error);
  client.close();
  process.exit(1);
}

client.close();
