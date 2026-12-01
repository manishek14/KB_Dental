/**
 * Phone/identifier helpers for Banafsheh.Identity.
 *
 * Iranian mobile numbers are normalized to the canonical `09xxxxxxxxx`
 * format, emails are detected with a pragmatic pattern, and masking
 * follows the product spec (`091*****256`).
 */

const IR_MOBILE_RE = /^(?:\+98|0098|9|0)?9(\d{9})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type IdentifierKind = "email" | "phone" | "invalid";

/**
 * Detect whether a login identifier is an email or a mobile number.
 */
export function detectIdentifier(raw: string): IdentifierKind {
  const value = raw.trim();
  if (!value) return "invalid";
  if (EMAIL_RE.test(value)) return "email";
  if (IR_MOBILE_RE.test(value)) return "phone";
  return "invalid";
}

/**
 * Normalize an Iranian mobile number to `09xxxxxxxxx`.
 * Accepts `+989121234567`, `00989121234567`, `9121234567`, `09121234567`.
 * Returns `null` when the input is not a valid Iranian mobile.
 */
export function normalizePhone(raw: string): string | null {
  const value = raw.replace(/[\s\-()-]/g, "");
  const match = IR_MOBILE_RE.exec(value);
  if (!match) return null;
  return `09${match[1]}`;
}

/**
 * Mask a normalized mobile for display, e.g. `09121234567` -> `091*****567`.
 * The product spec example is `091*****256`: first 3 digits, 5 stars,
 * last 3 digits.
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return phone;
  const head = digits.slice(0, 3);
  const tail = digits.slice(-3);
  const masked = Math.max(digits.length - 6, 5);
  return `${head}${"*".repeat(masked)}${tail}`;
}
