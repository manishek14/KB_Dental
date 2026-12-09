import { mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);

// Prisma URLs look like file:./db/custom.db — strip the scheme and resolve.
let dbPath = process.env.DATABASE_URL ?? "";
if (dbPath.startsWith("file:")) dbPath = dbPath.slice(5);
dbPath = dbPath.trim();
if (!dbPath) dbPath = "db/custom.db";
dbPath = path.isAbsolute(dbPath) ? dbPath : path.join(repoRoot, dbPath);

if (!existsSync(dbPath)) {
  // No database yet: there is nothing to back up. Exiting 0 here is required
  // so that `db:push` (db-backup && prisma db push) can bootstrap a fresh
  // database — this is exactly what fresh clones and the deployment build
  // rely on when the workspace has no db/custom.db (it is git-ignored by
  // design). Failing here would abort the whole build.
  console.log(
    `NOTE: database file not found: ${dbPath} — skipping backup (nothing to back up); prisma db push will create it.`
  );
  process.exit(0);
}

const targetDir = path.resolve(repoRoot, process.argv[2] ?? "backups/db");
mkdirSync(targetDir, { recursive: true });

const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, "")
  .replace("T", "-")
  .slice(0, 15); // YYYYmmdd-HHMMSS
const target = path.join(
  targetDir,
  `${path.basename(dbPath, ".db")}-${stamp}.db`
);

// SQLite online backup: `VACUUM INTO` writes a clean, consistent copy of the
// source database into a NEW file (the target must not exist beforehand).
const source = new DatabaseSync(dbPath, { readOnly: true });
try {
  source.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
} finally {
  source.close();
}

console.log(`backup written: ${target}`);
console.log(
  "Restore: stop the app, copy this file over the live db, remove -wal/-shm, restart."
);
