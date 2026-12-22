import path from 'node:path'
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

/**
 * Relative SQLite URLs are normalized to ABSOLUTE ones anchored at the
 * project root (process.cwd()).
 *
 * WHY THIS EXISTS: Prisma resolves relative `file:` paths relative to the
 * schema file for CLI commands (`prisma db push` -> <schema-dir>/db/custom.db)
 * but relative to the process CWD for the runtime engine. A relative
 * DATABASE_URL therefore pointed at DIFFERENT files for schema sync vs. the
 * app, which broke fresh clones and production builds with
 * "Error code 14: Unable to open the database file".
 *
 * Normalizing at both boundaries (here + scripts/prisma-with-db.mjs for the
 * CLI) makes the documented repo-root-relative path `db/custom.db` mean the
 * same physical file everywhere: dev, build prerender, standalone start and
 * Docker (WORKDIR /app).
 */
function resolvedDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL
  if (!raw) return undefined
  if (!raw.startsWith('file:')) return raw
  const filePath = raw.slice('file:'.length)
  if (path.isAbsolute(filePath)) return raw
  return `file:${path.resolve(process.cwd(), filePath)}`
}

/**
 * Query logging (which echoes parameter values, including patient data) is a
 * development-only convenience. Production logs errors/warnings only so
 * personal data never leaks into server logs.
 */
const logLevels =
  process.env.NODE_ENV === 'production'
    ? (['error', 'warn'] as const)
    : (['query', 'error', 'warn'] as const)

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: [...logLevels],
    datasourceUrl: resolvedDatabaseUrl(),
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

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
    return await query()
  } catch (error) {
    console.error('[db] public read failed — serving fallback', error)
    return fallback
  }
}
