/**
 * Boot-time SQLite schema bootstrap for the ZCode Sites cloud runtime.
 *
 * The published package deliberately contains NO database file (the sandbox
 * `db/custom.db` holds local working data and must not be shipped). Instead
 * the schema (DDL only, zero rows) is applied here on first boot, so every
 * Prisma-backed route starts with an honest empty state instead of crashing
 * with "Error code 14: Unable to open the database file".
 *
 * Idempotent: an existing, non-empty database is left untouched.
 *
 * Runs on the cloud's Node.js 24 via the built-in `node:sqlite` module.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, "custom.db");
const schemaPath = path.join(process.cwd(), "db", "schema.sql");

if (!existsSync(schemaPath)) {
  console.error(`[boot-db] ERROR: schema file missing: ${schemaPath}`);
  process.exit(1);
}

const isNewDb = !existsSync(dbPath) || statSync(dbPath).size === 0;
const conn = new DatabaseSync(dbPath);

if (isNewDb) {
  const ddl = readFileSync(schemaPath, "utf8");
  conn.exec(ddl);
  const tables = conn
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    )
    .all();
  console.log(
    `[boot-db] applied empty schema to ${dbPath} (${tables.length} tables)`
  );
} else {
  console.log(`[boot-db] existing database found, skipping bootstrap: ${dbPath}`);
}

conn.close();
