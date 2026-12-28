import path from "node:path";
import { existsSync } from "node:fs";

/**
 * Boot-time migration hook (Task 0 — Prisma → Drizzle).
 *
 * Runs from src/instrumentation.ts on EVERY server start (dev + production
 * standalone) BEFORE any route serves traffic:
 *
 *   - applies ONLY pending migrations from drizzle/meta/_journal.json
 *     (tracked in the __drizzle_migrations table — second boot is a no-op),
 *   - never recreates, resets or wipes the database; every migration in
 *     this repo is additive (CREATE ... IF NOT EXISTS / ADD COLUMN guards),
 *   - a migration FAILURE is loud but non-fatal for the server process:
 *     admin/public pages keep their existing fail-soft behavior and the
 *     operator sees the error in the boot log instead of a crashed service.
 *
 * The standalone build carries the drizzle/ folder (copy-standalone-assets).
 * The migrations folder is resolved against process.cwd() — the SAME anchor
 * src/lib/db.ts uses for the DATABASE_URL contract.
 */
export async function migrateDbOnBoot(): Promise<void> {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    // `next build` prerender must never mutate the database.
    return;
  }

  try {
    const { createClient } = await import("@libsql/client");
    const { drizzle } = await import("drizzle-orm/libsql");
    const { migrate } = await import("drizzle-orm/libsql/migrator");
    const { resolvedDatabaseUrl, ensureSqliteParentDir } = await import("@/lib/db");

    const url = ensureSqliteParentDir(resolvedDatabaseUrl());
    const migrationsFolder = path.resolve(process.cwd(), "drizzle");
    if (!existsSync(path.join(migrationsFolder, "meta", "_journal.json"))) {
      console.warn(
        `[db-boot] migrations folder missing at ${migrationsFolder} — skipping boot migrate (run db:migrate manually).`
      );
      return;
    }

    const client = createClient({ url });
    const db = drizzle(client);
    await migrate(db, { migrationsFolder });
    client.close();
    console.log(`[db-boot] pending migrations ensured (url=${url})`);
  } catch (error) {
    // LOUD, never silent — but the server stays up (fail-soft contract).
    console.error("[db-boot] migration failed:", error);
  }
}
