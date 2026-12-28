/**
 * Iranian official public holidays — booking block list (owner requirement).
 *
 * The booking calendar must never offer a slot on a Friday or on an official
 * Iranian public holiday. Blocked days come from two sources:
 *
 *  0. MAINTAINED DATASET (owner requirement §5) — at runtime the server merges
 *     an upstream, actively-maintained holiday JSON dataset OVER this engine
 *     (see src/lib/api/holiday-source.ts). This file stays the always-available
 *     deterministic fallback that must not depend on the network.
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

/**
 * Owner round §9 — the FIXED 3-year hardcap is gone. Solar-fixed holidays
 * are month/day pairs identical EVERY Jalali year, so the engine now
 * materializes them across a wide 1400–1460 window (61 years ≈ 670 entries,
 * trivially cheap) and exposes exact per-year helpers — the booking calendar
 * can never "run out" of covered years again. JALALI_YEARS stays only as the
 * DEFAULT year list for the maintained-dataset fetcher (holiday-source.ts),
 * which now takes explicit requested years.
 */
export const SOLAR_YEAR_MIN = 1400;
export const SOLAR_YEAR_MAX = 1460;
export const JALALI_YEARS = [1404, 1405, 1406] as const;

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
  // ۲۹ اسفند — on the official list (تعطیلات رسمی) but was missing here until
  // the owner round cross-checked the dataset; the last day of the year was
  // bookable while every government office is closed.
  { month: 12, day: 29, name: "ملی شدن صنعت نفت" },
];

/**
 * Lunar (Hijri) holidays: month/day pairs that are official holidays.
 * Completed in the owner round (§5) against the official lunar list —
 * ۸ ربیع‌الاول، ۱۳ و ۲۷ رجب، ۲۵ شوال and آخر صفر were on تعطیلات رسمی but
 * missing here, so the fallback engine under-blocked those closures.
 */
const LUNAR_HOLIDAYS: { month: number; day: number; name: string }[] = [
  { month: 1, day: 9, name: "تاسوعا" },
  { month: 1, day: 10, name: "عاشورا" },
  { month: 2, day: 20, name: "اربعین" },
  { month: 2, day: 28, name: "رحلت پیامبر و شهادت امام حسن (ع)" },
  // آخر صفر (شهادت امام رضا) is the LAST day of Safar — 29 or 30 depending on
  // the year. Safar 29 exists every Hijri year, so this approximation over- or
  // under-blocks by at most one day; the dataset layer carries the exact day.
  { month: 2, day: 29, name: "شهادت امام رضا (ع)" },
  { month: 3, day: 8, name: "شهادت امام حسن عسکری (ع)" },
  { month: 3, day: 17, name: "ولادت پیامبر و امام صادق (ع)" },
  { month: 5, day: 3, name: "شهادت حضرت فاطمه (س)" },
  { month: 7, day: 13, name: "ولادت امام علی (ع)" },
  { month: 7, day: 27, name: "مبعث حضرت رسول اکرم (ص)" },
  { month: 8, day: 15, name: "ولادت امام مهدی (عج)" },
  { month: 9, day: 21, name: "شهادت امام علی (ع)" },
  { month: 10, day: 1, name: "عید فطر" },
  { month: 10, day: 2, name: "عید فطر" },
  { month: 10, day: 25, name: "شهادت امام صادق (ع)" },
  { month: 12, day: 10, name: "عید قربان" },
  { month: 12, day: 18, name: "عید غدیر" },
];

/**
 * Gregorian window the lunar holidays are materialised into. Owner round §9:
 * widened to 2035-12-31 (≈11 years of Umm al-Qura walks, still deterministic
 * and offline) — YEARS BEYOND THE WINDOW get NO lunar cells at all rather
 * than fabricated ones (observable via /api/holidays coverage metadata and
 * the maintained-dataset layer, which remains the source of truth for exact
 * official dates).
 */
const LUNAR_WINDOW_START = "2025-01-01";
const LUNAR_WINDOW_END = "2035-12-31";
export const LUNAR_COVERAGE = { start: LUNAR_WINDOW_START, end: LUNAR_WINDOW_END } as const;

/**
 * Owner escape hatch: exact ISO overrides for holidays the lunar computation
 * got wrong (crescent-visibility differences) — add "YYYY-MM-DD" here and it
 * wins LAST, even over the maintained dataset (holiday-source.ts re-applies
 * these after its merge). Remove entries only after verifying the official
 * Iranian calendar.
 *
 * owner-directed (owner screenshot cited ۲ دی و ۹ اسفند): the authoritative
 * rows match the official ۱۴۰۵ lunar closures AND the maintained dataset
 * (taghvim-data 1405.json) — «ولادت امام علی (ع)» on ۲ دی ۱۴۰۵ (2026-12-23)
 * and «شهادت امام علی (ع)» on ۹ اسفند ۱۴۰۵ (2027-02-28). The ۱۴۰۴ rows below
 * guard the owner's round-6 cite of the same Jalali month/day; both are in
 * the past and cannot be selected.
 */
export const EXTRA_HOLIDAY_ISO: { iso: string; name: string }[] = [
  { iso: "2026-12-23", name: "ولادت امام علی (ع)" }, // ۲ دی ۱۴۰۵
  { iso: "2027-02-28", name: "شهادت امام علی (ع)" }, // ۹ اسفند ۱۴۰۵
  { iso: "2025-12-23", name: "تعطیل رسمی — ۲ دی ۱۴۰۴" }, // owner-directed
  { iso: "2026-02-28", name: "تعطیل رسمی — ۹ اسفند ۱۴۰۴" }, // owner-directed
];

/**
 * Owner round 7 §11 — Hijri (month, day) pairs whose OFFICIAL Iranian date
 * is pinned by EXTRA_HOLIDAY_ISO / the maintained dataset and where the
 * built-in Umm al-Qura walk provably lands on the WRONG cell. The walk must
 * SKIP these pairs entirely — the authoritative ISO is re-applied from
 * EXTRA_HOLIDAY_ISO below. Skipping (not shifting) keeps fragile manual
 * day-shifts out of the engine (owner requirement).
 *
 * Proven case: ۱۳ رجب «ولادت امام علی (ع)» ۱۴۰۵ — the official day is
 * ۲ دی ۱۴۰۵ = 2026-12-23 (taghvim-data 1405.json agrees), but the Umm al-Qura
 * walk hits ۱۳ رجب on 2026-12-22 = ۱ دی ۱۴۰۵, styling BOTH cells — exactly
 * the owner's «the ۲ دی holiday also appears on ۱ دی» screenshot. With the
 * pair skipped, ۱ دی stays an ordinary day unless the dataset says otherwise.
 */
const OWNER_PINNED_LUNAR_PAIRS: { month: number; day: number }[] = [
  { month: 7, day: 13 },
];

/**
 * Jalali (y, m, d) -> ISO Gregorian yyyy-MM-dd. Exported so the maintained
 * dataset layer converts its Jalali-keyed records through the SAME one
 * conversion path as this engine (one source of truth, no second converter).
 */
export function jalaliToGregorianIso(jy: number, jm: number, jd: number): string {
  return new DateObject({
    calendar: persian,
    year: jy,
    month: jm,
    day: jd,
  })
    .convert(gregorian, gregorian_en)
    .format("YYYY-MM-DD");
}

const jalaliToIso = jalaliToGregorianIso;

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
 * Owner round §8 (holiday single-day bug) — ISO dates the LUNAR walk alone
 * produced. These are the only approximation-made entries in the registry:
 * solar-fixed dates convert exactly, and EXTRA_HOLIDAY_ISO rows are
 * owner/dataset-verified. The merge layer (holiday-source.ts) drops a lunar
 * cell when it sits ADJACENT to a day the authoritative dataset/owner list
 * already closes — the Umm al-Qura walk lands ±1 day from the official
 * Iranian Hijri calendar (e.g. ۱۴۰۵ مبعث: walk hits ۱۵ دی, official is ۱۶ دی),
 * and keeping both painted TWO red cells for ONE holiday.
 */
export const LUNAR_APPROX_HOLIDAYS: Map<string, string> = (() => {
  const approx = new Map<string, string>();
  if (!hijriFormatter) return approx;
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
    if (!hit) continue;
    if (
      OWNER_PINNED_LUNAR_PAIRS.some(
        (p) => p.month === hijri.month && p.day === hijri.day
      )
    ) {
      continue;
    }
    approx.set(iso, hit.name);
  }
  return approx;
})();

/** Exported for the merge layer / verify script (day-shift on ISO dates). */
export { addDaysIso };

/**
 * The built holiday set: ISO date -> Persian holiday name (used by the
 * picker tooltip / booking guard messages).
 */
function buildHolidayMap(): Map<string, string> {
  const map = new Map<string, string>();

  // Solar-fixed — owner round §9: EVERY year in the wide window, not just
  // the old 3-year hardcap.
  for (let jy = SOLAR_YEAR_MIN; jy <= SOLAR_YEAR_MAX; jy++) {
    for (const holiday of SOLAR_FIXED) {
      map.set(jalaliToIso(jy, holiday.month, holiday.day), holiday.name);
    }
  }

  // Lunar: walk the Gregorian window day by day (UTC, tz-safe) and match
  // Hijri month/day against the list.
  if (hijriFormatter) {
    for (const [iso, name] of LUNAR_APPROX_HOLIDAYS) {
      map.set(iso, name);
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
