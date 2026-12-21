/**
 * Owner round §1/§2 — the site-wide Jalali weekday header: SINGLE letters
 * ش ی د س چ پ ج (Saturday-first, matching the Persian calendar's
 * weekStartDayIndex 0). react-multi-date-picker renders these strings
 * verbatim in the calendar header, replacing the library's two-letter
 * shorts (ش‌ن یک دو …). Shared by the booking form and the admin publish
 * date picker so every Jalali grid on the site reads identically.
 */
export const JALALI_WEEKDAY_LETTERS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
