import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Newsletter subscription endpoint (audit §5).
 *
 * STATE OF THE WORLD (documented, audit §5 note): there is currently NO
 * storage/CRM provider for newsletter subscribers — the Orchard backend has
 * no subscription module and the previous UI only SIMULATED success with a
 * client-side setTimeout (fake feedback, no persistence). Per the audit
 * contract this route does NOT pretend to succeed.
 *
 * What is real today:
 *   1. server-side validation (same contract as the client),
 *   2. per-IP rate limiting (anti-abuse budget),
 *   3. an explicit, honest error contract:
 *        501 { ok:false, error:"NEWSLETTER_NOT_CONFIGURED" }
 *      — the UI shows a real failure toast, never a fake success.
 *
 * Correct implementation path (when a provider is chosen — e.g. an
 * Orchard `Banafsheh.Support` subscribe action or a mailing service):
 * replace the 501 block below with the provider call and return
 * { ok:true } on acceptance. The client already renders both branches.
 */

const subscribeSchema = z.object({
  email: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/),
});

/** Anti-abuse: 5 attempts / 10 minutes per client IP. */
const IP_LIMIT = { limit: 5, windowMs: 10 * 60_000 } as const;

export async function POST(request: Request) {
  const ip = clientIpFrom(request.headers);
  const ipLimit = rateLimit(
    `newsletter:ip:${ip}`,
    IP_LIMIT.limit,
    IP_LIMIT.windowMs
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { ok: false, error: "NEWSLETTER_RATE_LIMITED" },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
      }
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = subscribeSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "NEWSLETTER_INVALID_EMAIL" },
      { status: 400 }
    );
  }

  // No storage provider is wired yet (see docblock) — fail HONESTLY.
  return NextResponse.json(
    { ok: false, error: "NEWSLETTER_NOT_CONFIGURED" },
    { status: 501 }
  );
}
