import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { getOrchardAdminDoctors, orchardAdmin } from "@/lib/orchard";
import { byClinicOrder } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Admin doctors collection endpoint (audit §3 single source of truth).
 *
 *   GET  /api/admin/clinic/doctors  — admin list INCLUDING drafts; every item
 *          carries doctorUserId so the panel can display the linked-account
 *          (booking eligibility) state explicitly.
 *   POST /api/admin/clinic/doctors  — create on the Orchard backend
 *
 * Next.js admin session required; Orchard enforces ManageClinic on the
 * service-account JWT. The booking form reads the same items.
 */

const doctorPayloadSchema = z.object({
  nameFa: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200).default(""),
  nameAr: z.string().trim().max(200).default(""),
  specialtyFa: z.string().trim().min(1).max(200),
  specialtyEn: z.string().trim().max(200).default(""),
  specialtyAr: z.string().trim().max(200).default(""),
  subSpecialty: z.string().trim().max(200).default(""),
  bioFa: z.string().trim().min(1).max(4000),
  bioEn: z.string().trim().max(4000).default(""),
  bioAr: z.string().trim().max(4000).default(""),
  image: z.string().trim().min(1).max(400).default("/images/doctor-1.png"),
  experienceYears: z.coerce.number().int().min(0).max(80).nullable().optional(),
  pricePerVisit: z.coerce.number().min(0).max(999_999_999).nullable().optional(),
  linkedUserId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  order: z.coerce.number().int().min(0).max(999).default(0),
  published: z.boolean().default(true),
});

type DoctorPayload = z.infer<typeof doctorPayloadSchema>;

/** Next.js editor payload -> Orchard DoctorInput (camelCase JSON). */
function toOrchardInput(payload: DoctorPayload) {
  return {
    FullName: payload.nameFa,
    LinkedUserId: payload.linkedUserId,
    Specialty: payload.specialtyFa,
    SubSpecialty: payload.subSpecialty,
    Bio: payload.bioFa,
    ExperienceYears: payload.experienceYears ?? undefined,
    PricePerVisit: payload.pricePerVisit ?? undefined,
    PhotoUrl: payload.image,
    FullNameEn: payload.nameEn,
    FullNameAr: payload.nameAr,
    SpecialtyEn: payload.specialtyEn,
    SpecialtyAr: payload.specialtyAr,
    BioEn: payload.bioEn,
    BioAr: payload.bioAr,
    Order: payload.order,
    Published: payload.published,
  };
}

export async function GET() {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { status, doctors } = await getOrchardAdminDoctors();

  if (status !== 200) {
    return NextResponse.json(
      { ok: false, error: "CLINIC_UNAVAILABLE" },
      { status: status === 0 || status === 401 || status === 403 ? 502 : status || 502 }
    );
  }

  return NextResponse.json({ ok: true, data: [...doctors].sort(byClinicOrder) });
}

export async function POST(request: Request) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const body: unknown = await request.json().catch(() => null);
  const parsed = doctorPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { status, data, error } = await orchardAdmin.createDoctor(
    toOrchardInput(parsed.data)
  );

  if (status !== 200 || !data?.contentItemId) {
    console.error("[admin/clinic/doctors] orchard create failed", status, error);
    return NextResponse.json(
      { ok: false, error: status === 0 ? "CLINIC_UNAVAILABLE" : "CREATE_FAILED" },
      { status: status === 0 ? 502 : status === 200 ? 500 : status }
    );
  }

  return NextResponse.json({ ok: true, data }, { status: 201 });
}
