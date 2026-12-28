import { NextResponse } from "next/server";
import { rawClient } from "@/lib/db";
import { ORCHARD_BASE, orchardFetch } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Observability health probe for the whole stack (design doc §observability).
 *
 * Reports, without leaking any secret:
 *   - service  : the Next.js API layer itself (always ok when this responds)
 *   - database : Prisma/SQLite round-trip (content path)
 *   - orchard  : loopback reachability of the Banafsheh.Identity API
 *                (identity path) — a bounded 5s probe, never a hang
 *
 * 200 when every dependency is healthy, 503 otherwise, so uptime monitors
 * and the deploy warm-up can distinguish "app up" from "backend wired".
 */

const ORCHARD_PROBE_TIMEOUT_MS = 5_000;

export async function GET() {
  const startedAt = Date.now();

  const checks: Record<string, { ok: boolean; detail: string }> = {};

  // Database (content path) — cheapest possible round-trip.
  try {
    await rawClient().execute("SELECT 1");
    checks.database = { ok: true, detail: "sqlite reachable" };
  } catch (error) {
    checks.database = {
      ok: false,
      detail: error instanceof Error ? error.message : "unreachable",
    };
  }

  // Orchard (identity path) — bounded probe of the real backend API base.
  try {
    const { status } = await orchardFetch<{ error?: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "health-probe", password: "" }),
      signal: AbortSignal.timeout(ORCHARD_PROBE_TIMEOUT_MS),
    });
    // Any structured HTTP response (200/400/401) proves the pipeline is up;
    // only status 0 (transport failure / timeout) means Orchard is down.
    checks.orchard = {
      ok: status !== 0,
      detail: status === 0 ? "unreachable" : `api responded ${status}`,
    };
  } catch (error) {
    checks.orchard = {
      ok: false,
      detail: error instanceof Error ? error.message : "unreachable",
    };
  }

  const healthy = Object.values(checks).every((c) => c.ok);

  return NextResponse.json(
    {
      ok: healthy,
      data: {
        service: "banafsheh-web",
        checks,
        orchardBase: ORCHARD_BASE.replace(/\/\/[^/]*@/, "//"),
        elapsedMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
    },
    { status: healthy ? 200 : 503 }
  );
}
