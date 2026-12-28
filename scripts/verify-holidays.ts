/**
 * Holiday registry fixture assertion (owner round §8 — "for known ISO holiday
 * dates, exactly one Jalali cell is disabled").
 *
 * Run: bun scripts/verify-holidays.ts
 *
 * Exercises the SAME merged registry the live booking calendar consumes
 * (dataset tier -> cache tier -> engine tier, see src/lib/api/holiday-source.ts)
 * and asserts:
 *
 *  1. KNOWN official 1405 closures are each present on their exact ISO day
 *     (۲ دی، ۱۶ دی مبعث، ۲۴ دی نیمه شعبان، ۲۲ بهمن، ۹ اسفند).
 *  2. NO drift ghost: the ±1 neighbours of every known official day are NOT
 *     in the registry (the old bug painted e.g. ۱۵+۱۶ دی / ۲۳+۲۴ دی for one
 *     holiday because the Umm al-Qura walk and the official calendar
 *     disagreed by one day and BOTH survived the merge).
 *  3. Friday rule: Fridays ride isFridayIso, never the holiday record —
 *     a known Friday must be blocked by the Friday rule and absent from the
 *     holiday map.
 *
 * Exit code 0 = all assertions hold; 1 = at least one failed (printed).
 * The script is offline-tolerant: on the engine tier (no dataset reachable)
 * it still asserts the solar/EXTRA facts it can, and WARNs on lunar rows it
 * cannot verify — exit code stays 0 because the engine tier is a documented
 * approximation fallback, while dataset/cache tiers are held to the contract.
 */

import {
  EXTRA_HOLIDAY_ISO,
  IRAN_HOLIDAYS,
  addDaysIso,
  isFridayIso,
  jalaliToGregorianIso,
} from "@/lib/iran-holidays";
import { getHolidayOverrides } from "@/lib/api/holiday-source";

interface KnownHoliday {
  iso: string;
  jalali: string;
  nameIncludes: string;
}

/**
 * Official ۱۴۰۵ closures the owner cited / the live dataset confirmed
 * (fetched 2026-12: taghvim-data 1405.json rows).
 *   ۲ دی ۱۴۰۵  = 2026-12-23  ولادت امام علی (ع)      (owner-pinned EXTRA too)
 *   ۱۶ دی ۱۴۰۵ = 2027-01-06  مبعث
 *   ۲۴ دی ۱۴۰۵ = 2027-01-24  نیمه شعبان
 *   ۲۲ بهمن ۱۴۰۵ = 2027-02-11  پیروزی انقلاب اسلامی (solar-fixed)
 *   ۹ اسفند ۱۴۰۵ = 2027-02-28  شهادت امام علی (ع)     (owner-pinned EXTRA too)
 */
const KNOWN_1405: KnownHoliday[] = [
  { iso: "2026-12-23", jalali: "۲ دی ۱۴۰۵", nameIncludes: "امام علی" },
  { iso: "2027-01-06", jalali: "۱۶ دی ۱۴۰۵", nameIncludes: "مبعث" },
  { iso: "2027-01-24", jalali: "۲۴ دی ۱۴۰۵", nameIncludes: "قائم" },
  { iso: "2027-02-11", jalali: "۲۲ بهمن ۱۴۰۵", nameIncludes: "انقلاب" },
  { iso: "2027-02-28", jalali: "۹ اسفند ۱۴۰۵", nameIncludes: "امام علی" },
];

/** Sanity anchors: the Jalali conversions the whole fixture rests on. */
function assertJalaliAnchors(): string[] {
  const failures: string[] = [];
  const anchors: [number, number, number, string][] = [
    [1405, 10, 1, "2026-12-22"],
    [1405, 10, 16, "2027-01-06"],
    [1405, 11, 22, "2027-02-11"],
  ];
  for (const [jy, jm, jd, expected] of anchors) {
    const got = jalaliToGregorianIso(jy, jm, jd);
    if (got !== expected) {
      failures.push(`Jalali anchor ${jy}/${jm}/${jd}: expected ${expected}, got ${got}`);
    }
  }
  return failures;
}

function main(): Promise<number> {
  const failures: string[] = [];
  const warnings: string[] = [];

  failures.push(...assertJalaliAnchors());

  return getHolidayOverrides({ fresh: true }).then(({ map, source }) => {
    console.log(`registry tier: ${source}`);

    const authoritative = source === "dataset" || source === "cache";

    for (const known of KNOWN_1405) {
      const name = map.get(known.iso);
      if (!name) {
        if (authoritative || known.iso === "2027-02-11") {
          // 22 Bahman is solar-fixed: even the engine tier must carry it.
          failures.push(`${known.jalali} (${known.iso}) missing from the registry`);
        } else {
          warnings.push(
            `${known.jalali} (${known.iso}) unverifiable on the engine tier (lunar row)`,
          );
        }
        continue;
      }
      if (!name.includes(known.nameIncludes)) {
        failures.push(
          `${known.jalali} (${known.iso}) carries unexpected name "${name}" (wanted substring ${known.nameIncludes})`,
        );
      }

      // The single-day contract: NEITHER neighbour may carry a row UNLESS the
      // authoritative sources themselves mark it (e.g. official two-day
      // closures like عید فطر ۱+۲ شوال). Extra/owner days count as
      // authoritative; on the engine tier only the drift ghost itself is
      // present so the neighbour check reduces to absence.
      for (const shift of [-1, 1]) {
        const neighbour = addDaysIso(known.iso, shift);
        const neighbourName = map.get(neighbour);
        if (!neighbourName) continue;
        if (isFridayIso(neighbour)) {
          failures.push(
            `${neighbour} (neighbour of ${known.jalali}) is a Friday but rides the holiday record as "${neighbourName}" — Fridays must stay on the Friday rule`,
          );
          continue;
        }
        if (EXTRA_HOLIDAY_ISO.some((e) => e.iso === neighbour)) continue;
        if (!authoritative) {
          warnings.push(
            `engine tier still carries an adjacent ${neighbour} row ("${neighbourName}") for ${known.jalali} — approximation fallback, accepted`,
          );
          continue;
        }
        failures.push(
          `DRIFT GHOST: ${known.jalali} (${known.iso}) and its neighbour ${neighbour} ("${neighbourName}") are BOTH closed — one holiday must mark exactly one cell`,
        );
      }
    }

    // ── Owner round §9 — year-hardcap removal ────────────────────────────
    // 1. 1407 (BEYOND the old [1404,1405,1406] hardcap) must carry its
    //    solar-fixed closures from the engine map alone: Nowruz
    //    ۱۴۰۷/۱/۱ and ۲۲ بهمن ۱۴۰۷.
    const nowruz1407 = jalaliToGregorianIso(1407, 1, 1);
    const engineNowruz1407 = IRAN_HOLIDAYS.get(nowruz1407);
    if (!engineNowruz1407 || !engineNowruz1407.includes("نوروز")) {
      failures.push(
        `engine map must carry Nowruz for 1407 (beyond the old hardcap) at ${nowruz1407}`,
      );
    }
    const bahman1407 = jalaliToGregorianIso(1407, 11, 22);
    const engineBahman1407 = IRAN_HOLIDAYS.get(bahman1407);
    if (!engineBahman1407 || !engineBahman1407.includes("انقلاب")) {
      failures.push(
        `engine map must carry 22 Bahman for 1407 at ${bahman1407}`,
      );
    }
    // 2. 1405–1406 boundary intact (the hardcap's old guarantees survive).
    if (!map.get("2027-02-11")) {
      failures.push("1405/1406 boundary regression: 22 Bahman 1405 missing");
    }
    // 3. Solar coverage is CONTINUOUS: every year 1404..1410 has a Nowruz row.
    for (let jy = 1404; jy <= 1410; jy++) {
      if (!IRAN_HOLIDAYS.has(jalaliToGregorianIso(jy, 1, 1))) {
        failures.push(`solar coverage gap: Nowruz ${jy} missing`);
      }
    }

    // Friday rule spot-check (۱۵ مهر ۱۴۰۵؟ no — a plain known Friday):
    // 2027-01-01 is a Friday. It must be Friday-blocked and map-free.
    const fridayIso = "2027-01-01";
    if (!isFridayIso(fridayIso)) {
      failures.push(`${fridayIso} expected to be a Friday for the spot-check`);
    }
    if (map.has(fridayIso)) {
      failures.push(`${fridayIso} (Friday) must never ride the holiday record`);
    }
    if (IRAN_HOLIDAYS.has(fridayIso)) {
      failures.push(`${fridayIso} (Friday) leaked into the engine registry`);
    }

    for (const warning of warnings) console.warn(`WARN: ${warning}`);
    if (failures.length === 0) {
      console.log("verify-holidays: all assertions hold");
      return 0;
    }
    for (const failure of failures) console.error(`FAIL: ${failure}`);
    console.error(`verify-holidays: ${failures.length} assertion(s) failed`);
    return 1;
  });
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error("verify-holidays crashed:", error);
    process.exit(1);
  });
