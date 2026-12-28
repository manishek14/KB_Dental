import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@/db/schema";

/**
 * SQLite data layer (Task 0 — Prisma → Drizzle).
 *
 * The runtime client is Drizzle over @libsql/client driving the SAME
 * SQLite file the app has always used (db/custom.db). Nothing about the
 * file, its rows or its schema changes on this swap: libsql is a drop-in
 * SQLite engine (same file format, same SQL).
 *
 * WHY THIS EXISTS (same contract as the previous Prisma client wrapper):
 *
 * Relative SQLite URLs are normalized to ABSOLUTE ones anchored at the
 * project root (process.cwd()).
 *
 * Prisma resolved relative `file:` paths relative to the schema file for
 * CLI commands but relative to the process CWD at runtime — two different
 * physical files for schema sync vs. the app. The same normalization is
 * kept here so the documented repo-root-relative path `db/custom.db`
 * means the same physical file everywhere: dev, build prerender,
 * standalone start and the deployment container.
 */
export function resolvedDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL || "file:./db/custom.db";
  if (!raw.startsWith("file:")) return raw;
  const filePath = raw.slice("file:".length);
  if (path.isAbsolute(filePath)) return raw;
  return `file:${path.resolve(process.cwd(), filePath)}`;
}

/**
 * Fresh-clone bootstrap guard (CI surfaced this: the db/ folder is
 * git-ignored by design, so on a pristine checkout the SQLite file's parent
 * directory does not exist and every open attempt dies with SQLITE_CANTOPEN
 * 14). CREATE-ONLY: it makes missing directories, never touches an existing
 * database file — the additive-migrations contract is untouched.
 */
export function ensureSqliteParentDir(url: string): string {
  if (!url.startsWith("file:")) return url;
  const filePath = url.slice("file:".length);
  const parent = path.dirname(filePath);
  if (!path.isAbsolute(parent) || parent === "/") return url;
  mkdirSync(parent, { recursive: true });
  return url;
}

const globalForDb = globalThis as unknown as {
  banafshehSqliteClient: Client | undefined;
};

function getOrCreateClient(): Client {
  if (globalForDb.banafshehSqliteClient) {
    return globalForDb.banafshehSqliteClient;
  }
  ensureSqliteParentDir(resolvedDatabaseUrl());
  const client = createClient({ url: resolvedDatabaseUrl() });
  // Prisma's engine always ran SQLite with foreign_keys = ON; keep the
  // exact same referential-integrity semantics (cascading deletes on the
  // PanelPatient family) instead of silently relying on SQLite's default.
  void client
    .execute("PRAGMA foreign_keys = ON")
    .catch((error) =>
      console.error("[db] failed to enable foreign_keys pragma", error),
    );
  globalForDb.banafshehSqliteClient = client;
  return client;
}

export type BanafshehDatabase = ReturnType<typeof createDrizzleDb>;

function createDrizzleDb() {
  return drizzle(getOrCreateClient(), { schema });
}

/**
 * The Drizzle client. Call sites keep the same `db.` import name as before:
 *
 *   import { db } from "@/lib/db";
 *   const rows = await db.select().from(contentGallery).where(...);
 */
export const db = createDrizzleDb();

/**
 * One-shot access to the underlying libsql client (raw SQL escape hatch —
 * used by the health probe's `SELECT 1` round-trip).
 */
export const rawClient = getOrCreateClient;

/**
 * PUBLIC-READ FAIL-SOFT GUARD.
 *
 * A thrown server-component error streams into the RSC payload as an error
 * row; during hydration React then aborts the boundary (minified "#441" in
 * production) and the visitor sees the full-page "This page couldn't load"
 * shell. A degraded SQLite file that still answers `SELECT 1` (health probe)
 * but misses app tables would otherwise take down home/news/gallery for
 * EVERY visitor.
 *
 * Visitor-facing reads therefore wrap in this helper and fall back to a sane
 * empty result; admin/panel/API paths keep strict throws so real faults are
 * still surfaced where they can be acted on.
 */
export async function dbReadSafe<T>(
  query: () => Promise<T>,
  fallback: T
): Promise<T> {
  try {
    return await query();
  } catch (error) {
    console.error("[db] public read failed — serving fallback", error);
    return fallback;
  }
}
