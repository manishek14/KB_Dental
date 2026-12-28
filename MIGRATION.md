# MIGRATION.md — Data layer: Prisma → Drizzle (Task 0)

## Why this migration exists

Production and sandbox repeatedly treated SQLite as empty or drifted from
code. Every boot/deploy re-applied schema from scratch (`prisma db push`,
regenerated `schema.sql`, fresh `$DATA_DIR`):

- columns defined in `prisma/schema.prisma` were missing from the live file
  (observed: `ContentGallery.beforeImage` — error P2022 on admin reads),
- "migration history" was meaningless (a push rewrites everything),
- the workflow invited a data-loss mindset ("just push again").

Prisma's SQLite connector has **no real migration safety in non-interactive
shells**: it applies destructive changes silently (verified in this repo's
history — an entire table with rows was dropped, exit 0, no prompt).

Drizzle replaces it with a **SQL-first, versioned, additive** pipeline:

- migrations are plain SQL files under `drizzle/` (reviewable in PRs),
- only **pending** migrations run, tracked in `__drizzle_migrations`,
- normal deploys **never** recreate the DB; adding a column keeps every row,
- the same SQLite file (`db/custom.db`) and all rows survive.

Out of scope: Orchard Core (.NET) identity/appointments/services — Orchard
keeps its own storage untouched. Only the Next.js app's data layer changed.

## What changed

| Before | After |
| --- | --- |
| `prisma/schema.prisma` | `src/db/schema.ts` (1:1 mirror, incl. `beforeImage`, `afterImage`, `isVideo`, `videoUrl`, `nationalId`) |
| PrismaClient runtime | Drizzle over `@libsql/client` (same file format) |
| `prisma db push` at boot/deploy | `migrateDbOnBoot()` (`src/instrumentation.ts` → `src/lib/db-boot.ts`) applies **pending only** |
| `db:push` / `db:push:force` / `db:reset` scripts | **Removed on purpose** |
| seed scripts on PrismaClient | seed scripts on Drizzle (`bun scripts/*.mjs`) |
| `scripts/prisma-with-db.mjs` | deleted (dead pipeline) |

Storage-format compatibility (verified empirically against real
Prisma-written rows): DateTime = INTEGER epoch ms
(`integer(..., { mode: 'timestamp_ms' })`), Boolean = INTEGER 0/1
(`integer(..., { mode: 'boolean' })`), ids = cuid-shaped strings via
`src/lib/cuid.ts`. A Prisma-era database reads back identically under
Drizzle — no data conversion happened or was needed.

## Daily operations

```bash
# SAFE LOCAL COMMAND: backup → migrate
pnpm run db:migrate          # = scripts/db-backup.mjs && scripts/db-migrate.mjs

# report pending migrations without applying
pnpm run db:migrate:check

# author a new additive migration (after editing src/db/schema.ts)
pnpm run db:generate         # drizzle-kit generate → review the SQL → commit
```

Migrations also apply automatically on server boot (dev + standalone start)
via `src/instrumentation.ts`; the standalone bundle carries `drizzle/`
(`scripts/copy-standalone-assets.mjs`).

### Rules for new migrations

1. **Additive only**: `CREATE TABLE IF NOT EXISTS`, `CREATE ... INDEX IF NOT
   EXISTS`, `ALTER TABLE ... ADD COLUMN`. Never `DROP`, `DELETE`, `UPDATE`,
   or table recreate in a shipped migration.
2. Migrate → verify (`db:migrate:check`, row counts) → commit both the
   migration SQL and the schema.ts change together.
3. Anything destructive needs a separate, explicit owner-approved plan —
   outside the normal pipeline.

## Baseline

`drizzle/0000_baseline.sql` is the verbatim DDL of the live database
(captured with `sqlite_master` before the swap), with `IF NOT EXISTS`
everywhere:

- on an existing database it is a **no-op** (tables/indexes already exist),
- on a fresh clone it bootstraps the complete schema,
- 20 app tables + indexes mirror the pre-migration production state exactly.

## Backup & rollback

Backups: `node scripts/db-backup.mjs` → `backups/db/custom-YYYYmmdd-HHMMSS.db`
(git-ignored; `VACUUM INTO` online snapshot, consistent while the app runs).
The pre-migration backup for this task: `backups/db/custom-20261228-044221.db`
(integrity verified: `PRAGMA integrity_check` = ok, 20 tables).

Rollback of the CODE (not the data): the swap changed client code only —
the SQLite file was never modified beyond the migration journal table. To
return to Prisma, restore the backup file and `git revert` the Task 0
commits; Prisma client regenerates via the still-present `postinstall`
step (`prisma` packages are kept installed intentionally — see below).

## Why Prisma packages are still installed

The sandbox keepalive (`scripts/loop-next.sh`) treats
`node_modules/.prisma/client/index.js` as part of a healthy dependency tree
and reinstalls on wipe — removing `prisma`/`@prisma/client` would fight that
guard. Zero `@prisma/client` imports remain in `src/` (acceptance criterion);
the packages are inert. Removing them entirely = delete from package.json +
update `tree_ok()` in `scripts/loop-next.sh` in the same commit.

## Fresh-clone path

```bash
pnpm install
node scripts/db-migrate.mjs   # bootstraps full schema on the empty store
bun scripts/seed-content.mjs  # optional demo content (DEMO_SEED=true opt-in)
pnpm run dev
```

Second boot: `db:migrate` answers with nothing to do (journal no-op).
