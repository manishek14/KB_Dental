/**
 * Picks a trilingual field (`{base}Fa` / `{base}En` / `{base}Ar`) from a
 * content item for the given locale, falling back to the Persian value
 * whenever the requested locale field is missing or blank.
 *
 * Accepts any object (Prisma rows, Orchard DTOs, clinic-directory items) —
 * the lookup is narrowed to an index signature internally.
 */
export function pickLocalized(item: object, base: string, locale: string): string {
  const record = item as Record<string, unknown>;
  // German (2026-12-29 owner round §8): content fields exist as Fa/En/Ar
  // triplets only — German visitors read the English content, and the
  // Persian fallback below still covers a missing En field.
  const suffix = locale === "fa" ? "Fa" : locale === "ar" ? "Ar" : "En";
  const value = record[`${base}${suffix}`];
  if (typeof value === "string" && value.trim().length > 0) return value;

  const fallback = record[`${base}Fa`];
  return typeof fallback === "string" ? fallback : "";
}
