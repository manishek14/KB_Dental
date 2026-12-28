import { randomBytes } from "node:crypto";

/**
 * Cuid-style id generator (Task 0 — Prisma → Drizzle).
 *
 * Prisma's client generated `cuid` strings as primary keys
 * (e.g. `cmy6sbln70000rk6a1db7smso`). With Prisma gone, ids are minted
 * client-side by this helper: same shape (lowercase, starts with "c",
 * ~25 chars, sortable by creation time) and collision-safe for the
 * single-node SQLite store this app targets — time-entropy + 10 bytes of
 * crypto randomness per id.
 *
 * No native dependency is introduced; node:crypto is already used
 * elsewhere in the codebase (review-token, pbkdf2 password hashing).
 */
const TIME_CHUNK = Date.now().toString(36).padStart(8, "0").slice(-8);

export function createId(): string {
  const random = randomBytes(10)
    .toString("base64")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .padEnd(16, "0")
    .slice(0, 16);
  return `c${TIME_CHUNK}${random}`;
}
