import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

/**
 * Appointment booking endpoint (skeleton).
 * Validates the payload server-side and returns a tracking reference.
 * TODO: Forward to the Orchard Core backend (Banafsheh.Appointment module)
 * once the backend host is deployed; see lib/api/endpoints.ts.
 */

const appointmentSchema = z.object({
  fullName: z.string().min(3),
  phone: z.string().regex(/^(\+98|0)?9\d{9}$/),
  service: z.string().min(1),
  preferredDate: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);

  const parsed = appointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errors: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  const reference = `APT-${Date.now().toString(36).toUpperCase()}`;

  return NextResponse.json({ ok: true, reference }, { status: 201 });
}
