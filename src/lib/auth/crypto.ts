import {
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

/**
 * Password + OTP primitives for Banafsheh.Identity.
 *
 * Passwords use PBKDF-style key derivation via node's built-in scrypt
 * (`salt:hash` hex format) so the project needs no external crypto
 * dependency. Verification is constant-time.
 */

const KEY_LENGTH = 64;
const ALGORITHM = "scrypt";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${ALGORITHM}$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== ALGORITHM) return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, "hex");
  const derived = scryptSync(password, salt, KEY_LENGTH);
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}

/** Six-digit numeric OTP as a string (leading zeros preserved). */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Opaque session token (256-bit entropy, hex). */
export function generateSessionToken(): string {
  return randomBytes(32).toString("hex");
}
