import { NextResponse } from "next/server";

import { getHolidayOverrides } from "@/lib/api/holiday-source";
import { IRAN_HOLIDAYS } from "@/lib/iran-holidays";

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

export async function GET() {
  try {
    const { map, source, fetchedAt } = await getHolidayOverrides();
    return NextResponse.json(
      {
        ok: true,
        data: {
          holidays: Object.fromEntries(map),
          source,
          fetchedAt,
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
        },
      },
      { headers: { "Cache-Control": "public, max-age=3600" } },
    );
  }
}
