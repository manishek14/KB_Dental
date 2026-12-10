import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { getOrchardAdminDoctors, orchardAdmin } from "@/lib/orchard";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Admin doctor item endpoint (audit §3 single source of truth).
 *
 *   GET    /api/admin/clinic/doctors/{id} — single item (drafts included)
 *   PUT    /api/admin/clinic/doctors/{id} — full update on Orchard
 *   PATCH  /api/admin/clinic/doctors/{id} — {published} toggle: reads the
 *          current item, merges the flag and performs a full PUT (Orchard's
 *          update contract replaces the whole part)
 *   DELETE /api/admin/clinic/doctors/{id} — remove from Orchard
 *
 * The doctorUserId on every item is the linked Orchard account: null means
 * the doctor is NOT bookable (slots/working-hours are keyed by that account).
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

async function findItem(id: string) {
  const { status, doctors } = await getOrchardAdminDoctors();
  if (status !== 200) return { status, item: null };
  const item = doctors.find((d) => d.contentItemId === id) ?? null;
  return { status: 200, item };
}

type DoctorItem = NonNullable<Awaited<ReturnType<typeof findItem>>["item"]>;

function itemToPayload(item: DoctorItem): DoctorPayload {
  return {
    nameFa: item.nameFa || item.fullName || "",
    nameEn: item.nameEn ?? "",
    nameAr: item.nameAr ?? "",
    specialtyFa: item.specialtyFa || item.specialty || "",
    specialtyEn: item.specialtyEn ?? "",
    specialtyAr: item.specialtyAr ?? "",
    subSpecialty: item.subSpecialty ?? "",
    bioFa: item.bioFa || item.bio || "",
    bioEn: item.bioEn ?? "",
    bioAr: item.bioAr ?? "",
    image: item.photoUrl || "/images/doctor-1.png",
    experienceYears: item.experienceYears ?? null,
    pricePerVisit: item.pricePerVisit ?? null,
    linkedUserId: item.doctorUserId ?? undefined,
    order: item.order ?? 0,
    published: item.published ?? true,
  };
}

function upstreamFailure(status: number) {
  return NextResponse.json(
    { ok: false, error: status === 0 ? "CLINIC_UNAVAILABLE" : "CLINIC_UPSTREAM_ERROR" },
    { status: status === 0 ? 502 : status || 502 }
  );
}

export async function GET(_request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  const { status, item } = await findItem(id);
  if (status !== 200) return upstreamFailure(status);
  if (!item) {
    return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, data: item });
}

export async function PUT(request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  const body: unknown = await request.json().catch(() => null);
  const parsed = doctorPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { status, data, error } = await orchardAdmin.updateDoctor(
    id,
    toOrchardInput(parsed.data)
  );

  if (status !== 200 || !data?.contentItemId) {
    console.error("[admin/clinic/doctors] orchard update failed", id, status, error);
    if (status === 404) {
      return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
    }
    return upstreamFailure(status);
  }

  return NextResponse.json({ ok: true, data });
}

export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  const body: unknown = await request.json().catch(() => null);
  const parsed = z.object({ published: z.boolean() }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { status, item } = await findItem(id);
  if (status !== 200) return upstreamFailure(status);
  if (!item) {
    return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
  }

  const merged = { ...itemToPayload(item), published: parsed.data.published };
  const { status: putStatus, error } = await orchardAdmin.updateDoctor(
    id,
    toOrchardInput(merged)
  );

  if (putStatus !== 200) {
    console.error("[admin/clinic/doctors] orchard publish-toggle failed", id, putStatus, error);
    return upstreamFailure(putStatus);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  const { status, error } = await orchardAdmin.deleteDoctor(id);

  if (status !== 200) {
    console.error("[admin/clinic/doctors] orchard delete failed", id, status, error);
    if (status === 404) {
      return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
    }
    return upstreamFailure(status);
  }

  return NextResponse.json({ ok: true });
}
