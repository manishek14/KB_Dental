import { NextResponse } from "next/server";
import DateObject from "react-date-object";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";

import { getHolidayOverrides } from "@/lib/api/holiday-source";
import {
  IRAN_HOLIDAYS,
  LUNAR_COVERAGE,
  SOLAR_YEAR_MAX,
  SOLAR_YEAR_MIN,
} from "@/lib/iran-holidays";

/**
 * Owner requirement §5 — the maintained Iranian public-holiday registry for
 * the booking flow.
 *
 * GET /api/holidays
 * -> { ok: true, data: { holidays: Record<"yyyy-MM-dd", persianName>, source, fetchedAt } }
 *
 * `source` exposes which tier of the fallback chain answered ("dataset" =
 * upstream JSON, "cache" = last-good snapshot on disk, "engine" = the
 * deterministic in-repo registry) so a degraded registry is observable
 * instead of silent.
 *
 * This handler NEVER throws: getHolidayOverrides already degrades
 * dataset -> cache -> engine, and the catch below pins the contract by
 * serving the deterministic engine map directly.
 *
 * Caching is layered: the route revalidates hourly (segment config below) and
 * tells browsers/CDNs the same via Cache-Control; the booking form also keeps
 * the payload in react-query for the session. Failure handling stays
 * client-side fail-soft — an unreachable /api/holidays must never block the
 * booking UI, which falls back to the static engine checks.
 */

export const revalidate = 3600;

/**
 * Owner round §9 — /api/holidays?year=1407[&month=1]
 *
 * `year` (Jalali) scopes the registry to ONE Jalali year — the maintained
 * dataset is fetched for THAT year (missing year file degrades honestly to
 * the engine tiers) and the engine's solar-fixed rules cover every year in
 * SOLAR_YEAR_MIN..SOLAR_YEAR_MAX. `month` (1..12) further narrows to one
 * Jalali month so month navigation fetches stay small. No params = the full
 * wide registry (previous contract, unchanged).
 *
 * Lunar honesty: cells exist ONLY inside LUNAR_COVERAGE — years outside the
 * window get NO fabricated lunar closures; coverage metadata below makes
 * that limit observable to the client and the operator.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawYear = url.searchParams.get("year");
  const rawMonth = url.searchParams.get("month");
  const year = rawYear ? Number.parseInt(rawYear, 10) : null;
  const month = rawMonth ? Number.parseInt(rawMonth, 10) : null;
  const validYear =
    year !== null && Number.isInteger(year) && year >= 1370 && year <= 1500
      ? year
      : null;
  const validMonth =
    month !== null && Number.isInteger(month) && month >= 1 && month <= 12
      ? month
      : null;

  try {
    const { map, source, fetchedAt } = await getHolidayOverrides({
      ...(validYear ? { years: [validYear] } : {}),
    });

    // Jalali (y, m) of an ISO key — for year/month scoping. Every ISO key in
    // the merged registry converts through the SAME one conversion path.
    let entries = [...map.entries()];
    if (validYear || validMonth) {
      entries = entries.filter(([iso]) => {
        const j = new DateObject({
          calendar: gregorian,
          date: new Date(`${iso}T00:00:00Z`),
          locale: gregorian_en,
        }).convert(persian, gregorian_en);
        if (validYear && Number(j.year) !== validYear) return false;
        if (validMonth && Number(j.month) !== validMonth) return false;
        return true;
      });
    }

    return NextResponse.json(
      {
        ok: true,
        data: {
          holidays: Object.fromEntries(entries),
          source,
          fetchedAt,
          coverage: {
            solarYears: `${SOLAR_YEAR_MIN}-${SOLAR_YEAR_MAX}`,
            lunarWindow: [LUNAR_COVERAGE.start, LUNAR_COVERAGE.end],
            requestedYear: validYear,
            requestedMonth: validMonth,
          },
        },
      },
      { headers: { "Cache-Control": "public, max-age=3600" } },
    );
  } catch {
    // Belt-and-braces: getHolidayOverrides is contractually non-throwing;
    // this branch exists so even a bug in it cannot break the route.
    return NextResponse.json(
      {
        ok: true,
        data: {
          holidays: Object.fromEntries(IRAN_HOLIDAYS),
          source: "engine",
          fetchedAt: null,
          coverage: {
            solarYears: `${SOLAR_YEAR_MIN}-${SOLAR_YEAR_MAX}`,
            lunarWindow: [LUNAR_COVERAGE.start, LUNAR_COVERAGE.end],
            requestedYear: validYear,
            requestedMonth: validMonth,
          },
        },
      },
      { headers: { "Cache-Control": "public, max-age=3600" } },
    );
  }
}
