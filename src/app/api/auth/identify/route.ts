import { NextResponse } from "next/server";
import { z } from "zod";
import { orchardFetch } from "@/lib/api/orchard-server";

export const dynamic = "force-dynamic";

/**
 * Banafsheh.Identity (real Orchard backend) — single-identifier identification
 * step. Forwards { identifier } to POST /api/auth/identify on Orchard and maps
 * the response to the shape the login UI expects:
 *   { kind: "email" | "phone", hasPassword, maskedPhone? }
 */

const identifySchema = z
  .object({
    identifier: z.string().trim().min(3).max(120),
  })
  .strict();

interface OrchardIdentifyResponse {
  found?: boolean;
  kind?: string;
  hasPassword?: boolean;
  maskedPhone?: string | null;
  isVerified?: boolean;
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = identifySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "AUTH_VALIDATION_FAILED" },
      { status: 400 }
    );
  }

  const { identifier } = parsed.data;

  const { status, data } = await orchardFetch<OrchardIdentifyResponse>(
    "/auth/identify",
    {
      method: "POST",
      body: JSON.stringify({ identifier }),
    }
  );

  if (status !== 200 || !data) {
    return NextResponse.json(
      { ok: false, error: "AUTH_SERVER_ERROR" },
      { status: status === 0 ? 502 : status }
    );
  }

  if (!data.found) {
    return NextResponse.json(
      { ok: false, error: "AUTH_ACCOUNT_NOT_FOUND" },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    data: {
      kind: data.kind?.toLowerCase() === "email" ? "email" : "phone",
      hasPassword: Boolean(data.hasPassword),
      maskedPhone: data.maskedPhone ?? undefined,
    },
  });
}
