import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import {
  mapOrchardStatusError,
  orchardFetch,
} from "@/lib/api/orchard-server";
import { normalizePhone } from "@/lib/auth/phone";
import { db } from "@/lib/db";
import { panelPatient } from "@/db/schema";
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
    // Owner round §11 — Diamond.Captcha: the one-time ref id minted by
    // /api/auth/captcha plus the user's retyped answer, both verified
    // server-side by the library (IMemoryCache) BEFORE any account is
    // created. The answer is consumed on success — one challenge, one
    // registration attempt.
    captchaRefId: z.string().min(5).max(256),
    // Owner round §3 — EXACTLY FOUR characters: the Orchard backend mints a
    // 4-char Diamond.Captcha code (ambiguous glyphs O/0/I/1/l removed) and
    // Validate compares the retyped answer literally; this 4-char shape rule
    // keeps wrong-length answers from ever reaching the backend.
    captchaAnswer: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{4}$/, "AUTH_CAPTCHA_SHAPE"),
    locale: z.enum(["fa", "en", "ar", "de"]).default("fa"),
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

  const { fullName, phone, email, password, locale, nationalId, captchaRefId, captchaAnswer } = parsed.data;

  // Owner round §11 — fail FAST on a wrong/expired CAPTCHA: the answer is
  // validated BY the Diamond.Captcha library inside the Orchard backend
  // (POST /auth/captcha/validate), consumed on success. Rejected before the
  // register call so a bot never reaches the OTP sender; an unreachable
  // backend is never a pass (never simulated).
  const captchaCheck = await orchardFetch<{ ok?: boolean }>(
    "/auth/captcha/validate",
    {
      method: "POST",
      body: JSON.stringify({ refId: captchaRefId, answer: captchaAnswer }),
    }
  );
  if (captchaCheck.status !== 200) {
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
    const existing = await db
      .select({ id: panelPatient.id })
      .from(panelPatient)
      .where(and(eq(panelPatient.phone, phone), isNull(panelPatient.orchardUserId)))
      .get();
    if (existing) {
      await db
        .update(panelPatient)
        .set({
          nationalId,
          fullName,
          ...(email ? { email } : {}),
        })
        .where(eq(panelPatient.id, existing.id));
    } else {
      await db.insert(panelPatient).values({
        fullName,
        phone,
        email: email ?? "",
        nationalId,
        // clinic-managed extras start empty; the panel profile shows them
        birthDate: "",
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
