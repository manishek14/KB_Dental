import type { Config } from "drizzle-kit";

/**
 * drizzle-kit config (Task 0 — Prisma → Drizzle).
 *
 * Only used at DEVELOPMENT time (`pnpm/bun x drizzle-kit generate`) to
 * author FUTURE additive migrations from src/db/schema.ts. Runtime applies
 * pending migrations from drizzle/ via scripts/db-migrate.mjs + the
 * instrumentation boot hook — never drizzle-kit.
 *
 * Baseline note: 0000_baseline.sql is hand-authored from the LIVE database
 * DDL (verbatim, IF NOT EXISTS everywhere). drizzle-kit diffing is NOT used
 * against the live database — never point drizzle-kit at production data.
 */
export default {
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
} satisfies Config;
