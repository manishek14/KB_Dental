import { NextResponse } from "next/server";
import { z } from "zod";
import {
  mapOrchardStatusError,
  orchardFetch,
} from "@/lib/api/orchard-server";
import { normalizePhone } from "@/lib/auth/phone";
import { verifyCaptcha } from "@/lib/auth/captcha";
import { db } from "@/lib/db";
import {
  isValidIranianNationalId,
  normalizeDigits,
} from "@/lib/validations/national-id";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — register step 1.
 * Forwards the payload to POST /api/auth/register on Orchard:
 *   { fullName, PhoneNumber, password, locale }  (email optional)
 * The Orchard response carries the dev OTP code (no SMS provider configured),
 * which is returned as `devCode` exactly like before.
 */

const registerSchema = z
  .object({
    fullName: z.string().trim().min(3).max(80),
    phone: z
      .string()
      .transform((value) => normalizePhone(value) ?? value)
      .refine((value) => /^09\d{9}$/.test(value)),
    // Owner round 7 §9 — REQUIRED Iranian national ID (کد ملی): normalized
    // (Persian/Arabic digits -> Latin) and checksum-validated through the
    // shared helper, persisted on the clinic-side user store for insurance
    // workflows (PanelPatient.nationalId — the panel profile already reads
    // it; no Prisma migration needed, the column exists).
    nationalId: z
      .string()
      .trim()
      .transform(normalizeDigits)
      .refine(isValidIranianNationalId),
    email: z
      .string()
      .trim()
      .max(120)
      .refine((value) => value.includes("@"))
      .optional()
      .or(z.literal("").transform(() => undefined)),
    password: z.string().min(8).max(72),
    // Hotfix §6C — stateless CAPTCHA: signed token from /api/auth/captcha
    // plus the user's retyped answer, verified BEFORE any Orchard call.
    captchaToken: z.string().min(10).max(512),
    captchaAnswer: z.string().trim().min(4).max(8),
    locale: z.enum(["fa", "en", "ar"]).default("fa"),
  })
  .strict();

interface OrchardRegisterResponseShape {
  userId?: string;
  phoneNumber?: string;
  message?: string;
  debugCode?: string | null;
  otpExpiresAtUtc?: string;
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { fullName, phone, email, password, locale, nationalId, captchaToken, captchaAnswer } = parsed.data;

  // Hotfix §6C — fail FAST on a wrong/expired/tampered CAPTCHA (inline error
  // on the form; the client refreshes the challenge). Rejected before the
  // Orchard call so a bot never reaches the OTP sender.
  if (!verifyCaptcha(captchaToken, captchaAnswer)) {
    return NextResponse.json(
      { ok: false, error: "AUTH_CAPTCHA_FAILED" },
      { status: 400 }
    );
  }

  const { status, data } = await orchardFetch<OrchardRegisterResponseShape>(
    "/auth/register",
    {
      method: "POST",
      // Orchard contract (confirmed live): PhoneNumber is capitalized,
      // fullName/password lowercase both bind case-insensitively.
      body: JSON.stringify({
        fullName,
        PhoneNumber: phone,
        password,
        locale,
        ...(email ? { Email: email } : {}),
      }),
    }
  );

  if (status !== 200 || !data?.userId) {
    const error = (data as { error?: string } | null)?.error;
    console.error(
      "[auth/register] orchard error",
      status,
      error,
      "phone=",
      parsed.data.phone
    );
    return NextResponse.json(
      { ok: false, error: mapOrchardStatusError(status, error) },
      { status: status === 0 ? 502 : status === 200 ? 400 : status }
    );
  }

  // Owner round 7 §9 — best-effort persistence of the national ID on the
  // clinic-side store (PanelPatient). Registration itself must never fail
  // because the store is unavailable; the panel's phone-claim backfill
  // attaches the row to the Orchard account on first authenticated visit.
  try {
    const existing = await db.panelPatient.findFirst({
      where: { phone, orchardUserId: null },
      select: { id: true },
    });
    if (existing) {
      await db.panelPatient.update({
        where: { id: existing.id },
        data: { nationalId, fullName, ...(email ? { email } : {}) },
      });
    } else {
      await db.panelPatient.create({
        data: {
          fullName,
          phone,
          email: email ?? "",
          nationalId,
          // clinic-managed extras start empty; the panel profile shows them
          birthDate: "",
        },
      });
    }
  } catch (persistError) {
    console.error(
      "[auth/register] nationalId persist skipped",
      persistError
    );
  }

  let expiresInSec: number | undefined;
  if (data.otpExpiresAtUtc) {
    const expiresAt = new Date(data.otpExpiresAtUtc).getTime();
    if (Number.isFinite(expiresAt)) {
      expiresInSec = Math.max(30, Math.round((expiresAt - Date.now()) / 1000));
    }
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        userId: data.userId,
        phone: data.phoneNumber ?? phone,
        expiresInSec,
        ...(data.debugCode ? { devCode: data.debugCode } : {}),
      },
    },
    { status: 201 }
  );
}
