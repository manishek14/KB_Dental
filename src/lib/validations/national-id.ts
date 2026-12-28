/**
 * Iranian national ID (کد ملی) — shared validation helpers (owner round 7 §9).
 *
 * ONE helper for every consumer (register form, register API) so the
 * normalization and the official checksum can never drift apart.
 *
 * Rules (official checksum, وزن‌های استاندارد):
 *   - exactly 10 digits AFTER normalizing Persian (۰-۹ U+06F0..) and
 *     Arabic-Indic (٠-٩ U+0660..) digits to Latin;
 *   - not a single repeated digit (0000000000 … 9999999999 are invalid);
 *   - sum(digit[i] * weight[i]) with weights 10..2 for the first nine digits,
 *     remainder mod 11: control digit == remainder when remainder < 2,
 *     otherwise control digit == 11 - remainder.
 */

const PERSIAN_DIGITS = /[\u06F0-\u06F9]/g;
const ARABIC_DIGITS = /[\u0660-\u0669]/g;

/** Persian/Arabic-Indic digits -> Latin digits (other characters unchanged). */
export function normalizeDigits(value: string): string {
  return value
    .replace(PERSIAN_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Owner round §5 — typing filter for کد ملی inputs.
 *
 * Persian/Arabic-Indic digits convert to Latin WHILE TYPING; every other
 * character (letters, punctuation, spaces) is dropped, capped at 10 digits.
 * Used by the register form's onChange so the field can never CONTAIN
 * something like "p012345678" — the API re-validates independently.
 */
export function filterNationalIdInput(value: string): string {
  return normalizeDigits(value)
    .replace(/[^0-9]/g, "")
    .slice(0, 10);
}

/** True when the value is a checksum-valid Iranian national ID (10 digits). */
export function isValidIranianNationalId(value: string): boolean {
  // Owner round §5 — STRICT shape: normalize FA/AR digits, then the WHOLE
  // value must be exactly 10 Latin digits. Letters or punctuation anywhere
  // invalidate (no silent \D stripping — "p0123456789" must NOT pass).
  const id = normalizeDigits(value.trim());
  if (!/^\d{10}$/.test(id)) return false;
  if (/^(\d)\1{9}$/.test(id)) return false;
  const control = Number(id[9]);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(id[i]) * (10 - i);
  const remainder = sum % 11;
  return remainder < 2 ? control === remainder : control === 11 - remainder;
}
