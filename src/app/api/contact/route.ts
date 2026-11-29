import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

const contactSchema = z.object({
  name: z.string().min(3).max(80),
  phone: z.string().regex(/^(\+98|0)?9\d{9}$/),
  email: z.string().max(120).optional(),
  subject: z.string().min(3).max(120),
  message: z.string().min(10).max(2000),
});

/**
 * Public contact form endpoint — stores the message in the admin inbox.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { name, phone, email, subject, message } = parsed.data;

  try {
    const created = await db.contactMessage.create({
      data: {
        name,
        phone,
        email: email ? email : null,
        subject,
        body: message,
      },
    });
    return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
  } catch (error) {
    console.error("[contact] message create failed", error);
    return NextResponse.json({ error: "Create failed" }, { status: 500 });
  }
}
