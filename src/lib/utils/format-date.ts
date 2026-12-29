const localeTags: Record<string, string> = {
  fa: "fa-IR",
  en: "en-US",
  ar: "ar",
  de: "de-DE",
};

/**
 * Locale-aware date formatting (fa uses the Persian calendar via fa-IR).
 */
export function formatDate(date: Date | string, locale = "fa"): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(localeTags[locale] ?? locale, {
    dateStyle: "medium",
  }).format(value);
}
