/**
 * Locale-aware formatting helpers for the patient panel.
 * fa-IR renders digits and dates with the Persian calendar by default.
 */

const localeTags: Record<string, string> = {
  fa: "fa-IR",
  en: "en-US",
  ar: "ar",
  de: "de-DE",
};

function tag(locale: string): string {
  return localeTags[locale] ?? locale;
}

export function panelNumber(value: number, locale = "fa"): string {
  return new Intl.NumberFormat(tag(locale)).format(value);
}

export function panelCurrency(value: number, locale = "fa"): string {
  return `${panelNumber(value, locale)} ${
    locale === "fa" ? "تومان" : locale === "ar" ? "تومان" : "Toman"
  }`;
}

export function panelWeekday(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), { weekday: "long" }).format(d);
}

export function panelDay(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), { day: "numeric" }).format(d);
}

export function panelMonth(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), { month: "long" }).format(d);
}

export function panelYear(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), { year: "numeric" }).format(d);
}

export function panelDate(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "long",
  }).format(d);
}

export function panelDateTime(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function panelTime(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(tag(locale), {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function panelCode(value: string, locale = "fa"): string {
  // Latin codes like BAN-24181 stay readable; digits localized for fa/ar.
  if (locale === "en") return value;
  const map = locale === "ar" ? "٠١٢٣٤٥٦٧٨٩" : "۰۱۲۳۴۵۶۷۸۹";
  return value.replace(/\d/g, (digit) => map[Number(digit)]);
}

/** Signed parts until the target moment (all >= 0 when in the future). */
export function panelCountdown(
  target: Date | string
): { days: number; hours: number; minutes: number; past: boolean } {
  const t = typeof target === "string" ? new Date(target) : target;
  const diff = t.getTime() - Date.now();
  const past = diff <= 0;
  const abs = Math.abs(diff);
  return {
    days: Math.floor(abs / DAY),
    hours: Math.floor((abs % DAY) / HOUR),
    minutes: Math.floor((abs % HOUR) / MINUTE),
    past,
  };
}

/** Phone digits → localized (fa/ar), keeping + and spaces. */
export function panelPhone(value: string, locale = "fa"): string {
  if (locale === "en") return value;
  const map = locale === "ar" ? "٠١٢٣٤٥٦٧٨٩" : "۰۱۲۳۴۵۶۷۸۹";
  return value.replace(/\d/g, (digit) => map[Number(digit)]);
}

/** Relative time like «۳ روز پیش» / "3 days ago". */
export function panelTimeAgo(date: Date | string, locale = "fa"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const rtf = new Intl.RelativeTimeFormat(tag(locale), { numeric: "auto" });
  if (diff < MINUTE) return rtf.format(0, "minute");
  if (diff < HOUR) return rtf.format(-Math.round(diff / MINUTE), "minute");
  if (diff < DAY) return rtf.format(-Math.round(diff / HOUR), "hour");
  if (diff < 30 * DAY) return rtf.format(-Math.round(diff / DAY), "day");
  return rtf.format(-Math.round(diff / (30 * DAY)), "month");
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MINUTE = 60_000;
