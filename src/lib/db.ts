import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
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
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
