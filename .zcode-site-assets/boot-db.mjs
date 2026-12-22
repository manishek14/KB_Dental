/**
 * Boot-time SQLite schema bootstrap for the ZCode Sites cloud runtime.
 *
 * The published package deliberately contains NO database file (the sandbox
 * `db/custom.db` holds local working data and must not be shipped). Instead
 * the schema (DDL only, zero rows) is applied here on first boot, so every
 * Prisma-backed route starts with an honest empty state instead of crashing
 * with "Error code 14: Unable to open the database file".
 *
 * Idempotent for new databases; for EXISTING databases it applies a
 * forward-ADDITIVE migration: every CREATE TABLE / CREATE INDEX statement
 * whose target does not exist yet is applied, so tables introduced by
 * newer builds (e.g. NewsletterSubscriber, 2026-12-15) appear on databases
 * created by older deployments — without touching any existing row, column
 * or table (drop/rename/column changes still need manual intervention).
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

/**
 * Split a Prisma-generated DDL file into individual statements. Quotes are
 * tracked so a semicolon inside a string default never terminates a
 * statement; leading comment-only lines are dropped.
 */
function splitStatements(sql) {
  const out = [];
  let cur = "";
  let inQuote = false;
  for (const ch of sql) {
    if (ch === "'") inQuote = !inQuote;
    if (ch === ";" && !inQuote) {
      const trimmed = cur.trim();
      const hasCode = trimmed
        .split("\n")
        .some((line) => !line.trimStart().startsWith("--"));
      if (hasCode) out.push(trimmed);
      cur = "";
    } else {
      cur += ch;
    }
  }
  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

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
  // Forward-additive migration on an existing database (see docblock).
  const ddl = readFileSync(schemaPath, "utf8");
  let added = 0;
  for (const stmt of splitStatements(ddl)) {
    // Prisma DDL prefixes statements with "-- CreateTable"/"-- CreateIndex"
    // comment lines; strip them before matching the statement kind.
    const code = stmt
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n")
      .trim();
    const m = code.match(
      /^CREATE (UNIQUE )?(INDEX|TABLE) (?:IF NOT EXISTS )?"?([A-Za-z_][A-Za-z0-9_]+)"?/i
    );
    if (!m) continue;
    const [, , kindRaw, name] = m;
    const kind = kindRaw.toUpperCase() === "TABLE" ? "table" : "index";
    const existing = conn
      .prepare(`SELECT name FROM sqlite_master WHERE type='${kind}' AND name=?`)
      .get(name);
    if (!existing) {
      conn.exec(stmt);
      added++;
      console.log(`[boot-db] migration: added ${kind} ${name}`);
    }
  }

  // Forward-additive COLUMN migration: newer builds may declare columns that
  // a persisted database's existing tables lack (2026-12-21 incident: the
  // stage's schema.sql predated ContentArticle.imagesJson, so the persisted
  // cloud DB never gained the column and EVERY contentArticle query — home
  // news teaser, /fa/news, detail, gallery — failed at render, streaming an
  // error row into the RSC payload and aborting hydration as React #441).
  // The table-additive pass above skips CREATE TABLE for existing tables, so
  // those declared columns would otherwise never appear. Diff the declared
  // columns against PRAGMA table_info and ALTER TABLE ADD COLUMN what is
  // missing. Additive only — no column is ever dropped, retyped or renamed.
  for (const stmt of splitStatements(ddl)) {
    const code = stmt
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n")
      .trim();
    const tm = code.match(/^CREATE TABLE "?([A-Za-z_][A-Za-z0-9_]+)"?/i);
    if (!tm) continue;
    const tableName = tm[1];
    const tableExists = conn
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
      .get(tableName);
    if (!tableExists) continue; // fresh tables come from the CREATE pass above
    const actual = new Set(
      conn.prepare(`PRAGMA table_info("${tableName}")`).all().map((r) => r.name)
    );
    for (const rawLine of code.split("\n")) {
      const line = rawLine.trim();
      // Column defs are quoted identifiers; table constraints (PRIMARY KEY /
      // UNIQUE / FOREIGN KEY / CHECK / CONSTRAINT) are never quoted-first.
      const cm = line.match(/^"([A-Za-z_][A-Za-z0-9_]*)"\s+(.+)$/);
      if (!cm) continue;
      const [, colName] = cm;
      if (actual.has(colName)) continue;
      let clause = line.replace(/,$/, "");
      // SQLite cannot ADD COLUMN with NOT NULL and no default on a table that
      // already holds rows; fall back to a nullable column and say so.
      if (/NOT NULL/i.test(clause) && !/\bDEFAULT\b/i.test(clause)) {
        clause = clause.replace(/\bNOT NULL\b\s*/i, "");
        console.log(
          `[boot-db] WARN: ${tableName}.${colName} declared NOT NULL without default — added nullable`
        );
      }
      conn.exec(`ALTER TABLE "${tableName}" ADD COLUMN ${clause}`);
      added++;
      console.log(`[boot-db] migration: added column ${tableName}.${colName}`);
    }
  }
  if (added > 0) {
    console.log(`[boot-db] forward migration applied (${added} statements)`);
  } else {
    console.log(
      `[boot-db] existing database found, schema already current: ${dbPath}`
    );
  }
}

conn.close();
