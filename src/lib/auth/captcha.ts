/**
 * Lightweight stateless CAPTCHA (hotfix §6C) — no third-party dependency.
 *
 * Flow:
 *   1. GET /api/auth/captcha mints a 4-character challenge (letters/digits,
 *      ambiguous glyphs 0/O/1/I/L excluded) and returns it together with an
 *      HMAC-signed token that binds (answer, expiry) — the signature makes
 *      the token unforgable without the server secret.
 *   2. The client shows the challenge (styled text — it is displayed anyway,
 *      this is a bot deterrent, not cryptography) and submits the answer +
 *      token with the register payload.
 *   3. POST /api/auth/register recomputes the HMAC over the SUBMITTED answer
 *      and the token's expiry: a wrong or expired answer fails verification,
 *      a tampered token fails the signature check. Nothing is stored
 *      server-side.
 *
 * Signing secret: NEXTAUTH_SECRET in production (start.sh always provisions
 * it); a per-boot random key as a development fallback so the module never
 * depends on local env wiring for its one job.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** 4 characters, ambiguous glyphs (0/O/1/I/L) excluded. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CHALLENGE_LENGTH = 4;
/** 10 minutes — generous for a human, useless for a bot farm. */
const TTL_MS = 10 * 60 * 1000;

const bootSecret =
  process.env.NEXTAUTH_SECRET || randomBytes(32).toString("hex");

function sign(payload: string): string {
  return createHmac("sha256", bootSecret).update(payload).digest("hex");
}

export interface CaptchaChallenge {
  /** The 4 characters the user must retype. */
  challenge: string;
  /** Opaque signed token bound to the answer + expiry. */
  token: string;
}

export function generateCaptcha(): CaptchaChallenge {
  let challenge = "";
  const bytes = randomBytes(CHALLENGE_LENGTH);
  for (let i = 0; i < CHALLENGE_LENGTH; i++) {
    challenge += ALPHABET[bytes[i] % ALPHABET.length];
  }
  const exp = Date.now() + TTL_MS;
  const token = `${exp}.${sign(`${challenge}.${exp}`)}`;
  return { challenge, token };
}

/**
 * Verify a submitted answer against its token. Case-insensitive, whitespace-
 * tolerant, Persian/Arabic digit tolerant (the clinic's users are on mobile
 * keyboards). Returns false on ANY structural problem — never throws.
 */
export function verifyCaptcha(token: unknown, answer: unknown): boolean {
  if (typeof token !== "string" || typeof answer !== "string") return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const exp = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  if (!/^[0-9a-f]{64}$/i.test(sig)) return false;

  const normalized = answer
    .trim()
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (d) =>
      String(
        d.codePointAt(0)! <= 0x06f9
          ? d.codePointAt(0)! - 0x06f0
          : d.codePointAt(0)! - 0x0660
      )
    )
    .toUpperCase();
  if (normalized.length !== CHALLENGE_LENGTH) return false;

  const expected = Buffer.from(sign(`${normalized}.${exp}`), "hex");
  const provided = Buffer.from(sig, "hex");
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}
