import { NextResponse, type NextRequest } from "next/server";
import {
  getValidAccessToken,
  orchardFetch,
} from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Real "my appointments" (Banafsheh.Appointment on Orchard).
 * GET /api/appointments/mine -> Orchard GET /api/appointments/mine (JWT).
 * Returns { items, total }; 401 when the visitor has no Orchard session.
 */

interface OrchardMineResponse {
  items?: Array<Record<string, unknown>>;
  total?: number;
}

export async function GET(request: NextRequest) {
  const accessToken = await getValidAccessToken();

  if (!accessToken) {
    return NextResponse.json(
      { ok: false, error: "AUTH_REQUIRED" },
      { status: 401 }
    );
  }

  const page = Number(request.nextUrl.searchParams.get("page")) || 1;
  const pageSize = Number(request.nextUrl.searchParams.get("pageSize")) || 50;

  const { status, data } = await orchardFetch<OrchardMineResponse>(
    `/appointments/mine?page=${page}&pageSize=${pageSize}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (status !== 200 || !data) {
    return NextResponse.json(
      { ok: false, error: "APPOINTMENT_SERVER_ERROR" },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  return NextResponse.json({
    ok: true,
    data: {
      items: data.items ?? [],
      total: data.total ?? 0,
    },
  });
}
