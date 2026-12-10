import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { getOrchardAdminServices, orchardAdmin } from "@/lib/orchard";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Admin service item endpoint (audit §3 single source of truth).
 *
 *   GET    /api/admin/clinic/services/{id} — single item (drafts included)
 *   PUT    /api/admin/clinic/services/{id} — full update on Orchard
 *   PATCH  /api/admin/clinic/services/{id} — {published} toggle: reads the
 *          current item, merges the flag and performs a full PUT (Orchard's
 *          update contract replaces the whole part, so a partial payload must
 *          never be forwarded blindly)
 *   DELETE /api/admin/clinic/services/{id} — remove from Orchard
 *
 * Next.js admin session required; Orchard enforces ManageClinic on the
 * service-account JWT. The booking form reads the same items, so every
 * mutation is immediately reflected there.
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

async function findItem(id: string) {
  const { status, services } = await getOrchardAdminServices();
  if (status !== 200) return { status, item: null };
  const item = services.find((s) => s.contentItemId === id) ?? null;
  return { status: 200, item };
}

function itemToPayload(item: NonNullable<Awaited<ReturnType<typeof findItem>>["item"]>): ServicePayload {
  return {
    titleFa: item.titleFa || item.title || "",
    titleEn: item.titleEn ?? "",
    titleAr: item.titleAr ?? "",
    descFa: item.descFa || item.shortDescription || "",
    descEn: item.descEn ?? "",
    descAr: item.descAr ?? "",
    icon: item.icon || "Sparkles",
    durationMin: item.durationMinutes ?? null,
    price: item.price ?? 0,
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
  const parsed = servicePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { status, data, error } = await orchardAdmin.updateService(
    id,
    toOrchardInput(parsed.data)
  );

  if (status !== 200 || !data?.contentItemId) {
    console.error("[admin/clinic/services] orchard update failed", id, status, error);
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
  const { status: putStatus, error } = await orchardAdmin.updateService(
    id,
    toOrchardInput(merged)
  );

  if (putStatus !== 200) {
    console.error("[admin/clinic/services] orchard publish-toggle failed", id, putStatus, error);
    return upstreamFailure(putStatus);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  const { status, error } = await orchardAdmin.deleteService(id);

  if (status !== 200) {
    console.error("[admin/clinic/services] orchard delete failed", id, status, error);
    if (status === 404) {
      return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
    }
    return upstreamFailure(status);
  }

  return NextResponse.json({ ok: true });
}
