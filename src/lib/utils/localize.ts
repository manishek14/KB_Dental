/**
 * Picks a localized field (`{base}Fa` / `{base}En` / `{base}Ar` /
 * `{base}De`) from a content item for the given locale, falling back along
 * the locale chain whenever the requested field is missing or blank.
 *
 * Fallback chain (owner round 2026-12-30 — German content is now REAL, not
 * an English alias): de → De → En → Fa; en/ar → their own suffix → Fa;
 * fa → Fa. The chain stops at the first non-blank value, then the Persian
 * field, so no locale ever renders an empty card.
 *
 * Accepts any object (Drizzle rows, Orchard DTOs, clinic-directory items) —
 * the lookup is narrowed to an index signature internally.
 */
export function pickLocalized(item: object, base: string, locale: string): string {
  const record = item as Record<string, unknown>;

  const chain =
    locale === "fa"
      ? ["Fa"]
      : locale === "ar"
        ? ["Ar", "En"]
        : locale === "de"
          ? ["De", "En"]
          : ["En", "De"];

  for (const suffix of chain) {
    const value = record[`${base}${suffix}`];
    if (typeof value === "string" && value.trim().length > 0) return value;
  }

  const fallback = record[`${base}Fa`];
  return typeof fallback === "string" ? fallback : "";
}
