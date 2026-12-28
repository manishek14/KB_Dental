import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { heroSlide } from "@/db/schema";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { validateHeroImage } from "@/lib/hero-image";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const slideUpdateSchema = z
  .object({
    image: z.string().min(1).max(300),
    imageAlt: z.string().max(200),
    titleStartFa: z.string().trim().min(1).max(160),
    titleStartEn: z.string().trim().min(1).max(160),
    titleStartAr: z.string().trim().min(1).max(160),
    titleHighlightFa: z.string().trim().max(160),
    titleHighlightEn: z.string().trim().max(160),
    titleHighlightAr: z.string().trim().max(160),
    subtitleFa: z.string().trim().max(400),
    subtitleEn: z.string().trim().max(400),
    subtitleAr: z.string().trim().max(400),
    ctaVisible: z.boolean(),
    textVisible: z.boolean(),
    sort: z.coerce.number().int().min(0).max(999),
    published: z.boolean(),
  })
  .partial();

export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  const parsed = slideUpdateSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "HERO_VALIDATION_FAILED", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  if (parsed.data.image) {
    const imageError = await validateHeroImage(parsed.data.image);
    if (imageError) {
      return NextResponse.json({ ok: false, error: imageError }, { status: 422 });
    }
  }

  const [row] = await db
    .update(heroSlide)
    .set(parsed.data)
    .where(eq(heroSlide.id, id))
    .returning()
    .all();
  if (!row) {
    return NextResponse.json({ ok: false, error: "HERO_NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, data: row });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { id } = await ctx.params;
  await db.delete(heroSlide).where(eq(heroSlide.id, id));
  return NextResponse.json({ ok: true });
}
