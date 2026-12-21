/**
 * Iranian official public holidays — booking block list (owner requirement).
 *
 * The booking calendar must never offer a slot on a Friday or on an official
 * Iranian public holiday. Blocked days come from two sources:
 *
 *  1. SOLAR-FIXED holidays — dates that are FIXED in the Jalali calendar
 *     (Nowruz, Islamic Republic Day, 15 Khordad uprising, 22 Bahman …).
 *     Declared below per Jalali year so the owner can extend the list by
 *     adding a single number to JALALI_YEARS.
 *
 *  2. LUNAR holidays — dates fixed in the Hijri (Islamic) calendar, which
 *     drift through the Gregorian year. They are computed for a bounded
 *     Gregorian window with the built-in islamic-umalqura calendar via Intl
 *     (no dependency, no network). NOTE: UmAlQura is the closest built-in
 *     approximation of the Iranian Hijri Qamari calendar; the published
 *     Iranian date may occasionally differ by one day. If the clinic needs
 *     an exact official day, add it explicitly to EXTRA_HOLIDAY_ISO below.
 *
 * Everything is a plain ISO Gregorian string (YYYY-MM-DD, clinic-neutral),
 * the same format the booking form stores — one conversion path.
 */

import DateObject from "react-date-object";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";

/** Fridays (JS getDay index 5) are always non-bookable. */
export const BOOKING_BLOCKED_WEEKDAY = 5;

/** Jalali years whose solar-fixed holidays are included (1404 = 2025/26). */
const JALALI_YEARS = [1404, 1405, 1406] as const;

/** Solar-fixed holidays, identical every Jalali year. */
const SOLAR_FIXED: { month: number; day: number; name: string }[] = [
  { month: 1, day: 1, name: "نوروز" },
  { month: 1, day: 2, name: "عید نوروز" },
  { month: 1, day: 3, name: "عید نوروز" },
  { month: 1, day: 4, name: "عید نوروز" },
  { month: 1, day: 12, name: "روز جمهوری اسلامی" },
  { month: 1, day: 13, name: "روز طبیعت" },
  { month: 3, day: 14, name: "رحلت امام خمینی" },
  { month: 3, day: 15, name: "قیام ۱۵ خرداد" },
  { month: 11, day: 22, name: "پیروزی انقلاب اسلامی" },
];

/** Lunar (Hijri) holidays: month/day pairs that are official holidays. */
const LUNAR_HOLIDAYS: { month: number; day: number; name: string }[] = [
  { month: 1, day: 9, name: "تاسوعا" },
  { month: 1, day: 10, name: "عاشورا" },
  { month: 2, day: 20, name: "اربعین" },
  { month: 2, day: 28, name: "رحلت پیامبر و شهادت امام حسن (ع)" },
  { month: 3, day: 17, name: "ولادت پیامبر و امام صادق (ع)" },
  { month: 5, day: 3, name: "شهادت حضرت فاطمه (س)" },
  { month: 8, day: 15, name: "ولادت امام مهدی (عج)" },
  { month: 9, day: 21, name: "شهادت امام علی (ع)" },
  { month: 10, day: 1, name: "عید فطر" },
  { month: 10, day: 2, name: "عید فطر" },
  { month: 12, day: 10, name: "عید قربان" },
  { month: 12, day: 18, name: "عید غدیر" },
];

/** Gregorian window the lunar holidays are materialised into. */
const LUNAR_WINDOW_START = "2025-01-01";
const LUNAR_WINDOW_END = "2027-12-31";

/**
 * Owner escape hatch: exact ISO overrides for holidays the lunar computation
 * got wrong (crescent-visibility differences) — add "YYYY-MM-DD" here and it
 * wins. Remove entries only after verifying the official Iranian calendar.
 */
export const EXTRA_HOLIDAY_ISO: { iso: string; name: string }[] = [];

function jalaliToIso(jy: number, jm: number, jd: number): string {
  return new DateObject({
    calendar: persian,
    year: jy,
    month: jm,
    day: jd,
  })
    .convert(gregorian, gregorian_en)
    .format("YYYY-MM-DD");
}

const hijriFormatter = (() => {
  try {
    return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return null; // ancient runtime — lunar list simply stays empty
  }
})();

function hijriOf(iso: string): { year: number; month: number; day: number } | null {
  if (!hijriFormatter) return null;
  try {
    const parts = hijriFormatter.formatToParts(new Date(`${iso}T00:00:00Z`));
    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? NaN);
    const year = get("year");
    const month = get("month");
    const day = get("day");
    if ([year, month, day].some(Number.isNaN)) return null;
    return { year, month, day };
  } catch {
    return null;
  }
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The built holiday set: ISO date -> Persian holiday name (used by the
 * picker tooltip / booking guard messages).
 */
function buildHolidayMap(): Map<string, string> {
  const map = new Map<string, string>();

  // Solar-fixed, per configured Jalali year.
  for (const jy of JALALI_YEARS) {
    for (const holiday of SOLAR_FIXED) {
      map.set(jalaliToIso(jy, holiday.month, holiday.day), holiday.name);
    }
  }

  // Lunar: walk the Gregorian window day by day (UTC, tz-safe) and match
  // Hijri month/day against the list.
  if (hijriFormatter) {
    for (
      let iso = LUNAR_WINDOW_START;
      iso <= LUNAR_WINDOW_END;
      iso = addDaysIso(iso, 1)
    ) {
      const hijri = hijriOf(iso);
      if (!hijri) continue;
      const hit = LUNAR_HOLIDAYS.find(
        (h) => h.month === hijri.month && h.day === hijri.day
      );
      if (hit) map.set(iso, hit.name);
    }
  }

  // Explicit overrides win over computed entries.
  for (const extra of EXTRA_HOLIDAY_ISO) {
    map.set(extra.iso, extra.name);
  }

  return map;
}

/** ISO date -> holiday name (Persian). Undefined = ordinary day. */
export const IRAN_HOLIDAYS: Map<string, string> = buildHolidayMap();

/** True when the given ISO date is an official Iranian public holiday. */
export function isIranHolidayIso(iso: string): boolean {
  return IRAN_HOLIDAYS.has(iso);
}

/** Holiday display name for an ISO date, or undefined. */
export function holidayNameIso(iso: string): string | undefined {
  return IRAN_HOLIDAYS.get(iso);
}

/** True when the given ISO date falls on a Friday (JS getDay 5, UTC-safe). */
export function isFridayIso(iso: string): boolean {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() === BOOKING_BLOCKED_WEEKDAY;
}

/** True when booking must be refused for this ISO date (Friday or holiday). */
export function isBlockedBookingDayIso(iso: string): boolean {
  return isFridayIso(iso) || isIranHolidayIso(iso);
}
