/**
 * Sanity bounds for clinic dates travelling through the public API.
 *
 * The booking form sends yyyy-MM-dd strings, but a malformed/mistyped value
 * must never reach Orchard: an earlier test booked "8009-09-09" because both
 * the Next routes and Orchard only validated the *format*. Format stays the
 * first gate; this adds hard calendar bounds on top.
 */

const MIN_DATE = "2024-01-01";
const MAX_DATE = "2100-12-31";

function compareIso(a: string, b: string): number {
  // yyyy-MM-dd strings compare lexicographically.
  return a < b ? -1 : a > b ? 1 : 0;
}

/** True when `date` is a real calendar date inside the clinic's sane range. */
export function isSaneClinicDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const parsed = new Date(`${date}T00:00:00Z`);
  // Reject non-existent dates such as 2025-02-30 (Date rolls over instead of
  // throwing, so re-serialize and compare).
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const normalized = parsed.toISOString().slice(0, 10);
  if (normalized !== date) {
    return false;
  }
  return compareIso(date, MIN_DATE) >= 0 && compareIso(date, MAX_DATE) <= 0;
}
