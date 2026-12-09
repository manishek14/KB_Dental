import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { getOrchardAdminServices, orchardAdmin } from "@/lib/orchard";
import { byClinicOrder } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Admin services collection endpoint (audit §3 single source of truth).
 *
 *   GET  /api/admin/clinic/services  — admin list INCLUDING drafts
 *   POST /api/admin/clinic/services  — create on the Orchard backend
 *
 * The Next.js admin session is required (guardAdminApi); Orchard enforces its
 * own ManageClinic permission on the service-account JWT. Everything is
 * proxied to the SAME Orchard content the booking form reads, so admin
 * changes are reflected in booking immediately.
 */

const servicePayloadSchema = z.object({
  titleFa: z.string().trim().min(1).max(200),
  titleEn: z.string().trim().max(200).default(""),
  titleAr: z.string().trim().max(200).default(""),
  descFa: z.string().trim().min(1).max(2000),
  descEn: z.string().trim().max(2000).default(""),
  descAr: z.string().trim().max(2000).default(""),
  icon: z.string().trim().min(1).max(40).default("Sparkles"),
  durationMin: z.coerce.number().int().min(0).max(600).nullable().optional(),
  price: z.coerce.number().min(0).max(999_999_999).default(0),
  order: z.coerce.number().int().min(0).max(999).default(0),
  published: z.boolean().default(true),
});

type ServicePayload = z.infer<typeof servicePayloadSchema>;

/** Next.js editor payload -> Orchard ServiceInput (camelCase JSON). */
function toOrchardInput(payload: ServicePayload) {
  return {
    Title: payload.titleFa,
    DurationMinutes: payload.durationMin ?? 0,
    Price: payload.price,
    ShortDescription: payload.descFa,
    Icon: payload.icon,
    TitleEn: payload.titleEn,
    TitleAr: payload.titleAr,
    ShortDescriptionEn: payload.descEn,
    ShortDescriptionAr: payload.descAr,
    Order: payload.order,
    Published: payload.published,
  };
}

export async function GET() {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { status, services } = await getOrchardAdminServices();

  if (status !== 200) {
    return NextResponse.json(
      { ok: false, error: "CLINIC_UNAVAILABLE" },
      { status: status === 0 || status === 401 || status === 403 ? 502 : status || 502 }
    );
  }

  return NextResponse.json({ ok: true, data: [...services].sort(byClinicOrder) });
}

export async function POST(request: Request) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const body: unknown = await request.json().catch(() => null);
  const parsed = servicePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { status, data, error } = await orchardAdmin.createService(
    toOrchardInput(parsed.data)
  );

  if (status !== 200 || !data?.contentItemId) {
    console.error("[admin/clinic/services] orchard create failed", status, error);
    return NextResponse.json(
      { ok: false, error: status === 0 ? "CLINIC_UNAVAILABLE" : "CREATE_FAILED" },
      { status: status === 0 ? 502 : status === 200 ? 500 : status }
    );
  }

  return NextResponse.json({ ok: true, data }, { status: 201 });
}
