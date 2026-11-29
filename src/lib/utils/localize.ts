/**
 * Picks a trilingual field (`{base}Fa` / `{base}En` / `{base}Ar`) from a
 * content item for the given locale, falling back to the Persian value
 * whenever the requested locale field is missing or blank.
 */
type LocalizedItem = Record<string, unknown>;

export function pickLocalized(
  item: LocalizedItem,
  base: string,
  locale: string
): string {
  const suffix = locale === "fa" ? "Fa" : locale === "en" ? "En" : "Ar";
  const value = item[`${base}${suffix}`];
  if (typeof value === "string" && value.trim().length > 0) return value;

  const fallback = item[`${base}Fa`];
  return typeof fallback === "string" ? fallback : "";
}
