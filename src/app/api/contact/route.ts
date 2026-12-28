import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { contactMessage } from "@/db/schema";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";

const contactSchema = z.object({
  name: z.string().min(3).max(80),
  phone: z.string().regex(/^(\+98|0)?9\d{9}$/),
  email: z.string().max(120).optional(),
  subject: z.string().min(3).max(120),
  message: z.string().min(10).max(2000),
});

/** Anti-spam budgets: 3 messages / 10 min per IP, 2 / 10 min per phone. */
const LIMITS = {
  ip: { limit: 3, windowMs: 10 * 60_000 },
  phone: { limit: 2, windowMs: 10 * 60_000 },
} as const;

/**
 * Public contact form endpoint — stores the message in the admin inbox.
 * Rate limited per client IP and per phone number to deter spam.
 */
export async function POST(request: Request) {
  const ip = clientIpFrom(request.headers);
  const ipLimit = rateLimit(
    `contact:ip:${ip}`,
    LIMITS.ip.limit,
    LIMITS.ip.windowMs
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
      }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { name, phone, email, subject, message } = parsed.data;

  const phoneLimit = rateLimit(
    `contact:phone:${phone.replace(/\D/g, "")}`,
    LIMITS.phone.limit,
    LIMITS.phone.windowMs
  );
  if (!phoneLimit.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      {
        status: 429,
        headers: { "Retry-After": String(phoneLimit.retryAfterSeconds) },
      }
    );
  }

  try {
    const [created] = await db
      .insert(contactMessage)
      .values({
        name,
        phone,
        email: email ? email : null,
        subject,
        body: message,
      })
      .returning({ id: contactMessage.id })
      .all();
    return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
  } catch (error) {
    console.error("[contact] message create failed", error);
    return NextResponse.json({ error: "Create failed" }, { status: 500 });
  }
}
