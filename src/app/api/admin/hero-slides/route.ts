import { NextResponse } from "next/server";
import { z } from "zod";
import { asc } from "drizzle-orm";
import { db } from "@/lib/db";
import { heroSlide } from "@/db/schema";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { validateHeroImage } from "@/lib/hero-image";

export const dynamic = "force-dynamic";

/**
 * Owner round §8 — Hero Slider CMS (admin-managed, Orchard-independent).
 *
 * GET  /api/admin/hero-slides — full list (drafts included), sort order.
 * POST /api/admin/hero-slides — create (image dimension-checked server-side).
 * PATCH /api/admin/hero-slides/{id} — partial update (re-checks image).
 * DELETE /api/admin/hero-slides/{id} — permanent delete.
 *
 * The home hero reads ONLY published rows (sort asc); an empty store falls
 * back to the i18n copy — the home page is never blank.
 */

const localeText = (max: number) => z.string().trim().min(1).max(max);
// Optional trilingual fields default to empty — absent keys never fail
// validation, they store "" (matches the NOT NULL DEFAULT '' columns).
const localeTextOptional = (max: number) =>
  z.string().trim().max(max).default("");

const slideCreateSchema = z.object({
  image: z.string().min(1).max(300),
  imageAlt: z.string().max(200).default(""),
  titleStartFa: localeText(160),
  titleStartEn: localeText(160),
  titleStartAr: localeText(160),
  titleHighlightFa: localeTextOptional(160),
  titleHighlightEn: localeTextOptional(160),
  titleHighlightAr: localeTextOptional(160),
  subtitleFa: localeTextOptional(400),
  subtitleEn: localeTextOptional(400),
  subtitleAr: localeTextOptional(400),
  ctaVisible: z.boolean().default(true),
  textVisible: z.boolean().default(true),
  sort: z.coerce.number().int().min(0).max(999).default(0),
  published: z.boolean().default(true),
});

export async function GET() {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const rows = await db
    .select()
    .from(heroSlide)
    .orderBy(asc(heroSlide.sort), asc(heroSlide.createdAt));
  return NextResponse.json({ ok: true, data: rows });
}

export async function POST(request: Request) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const parsed = slideCreateSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "HERO_VALIDATION_FAILED", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  // Server-side dimension contract: landscape ~16:9, ≥1920×1080 — a bad
  // upload is rejected here, never silently stretched.
  const imageError = await validateHeroImage(parsed.data.image);
  if (imageError) {
    return NextResponse.json(
      { ok: false, error: imageError },
      { status: 422 },
    );
  }

  const [row] = await db
    .insert(heroSlide)
    .values(parsed.data)
    .returning()
    .all();
  return NextResponse.json({ ok: true, data: row }, { status: 201 });
}
