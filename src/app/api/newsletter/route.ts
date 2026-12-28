import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { newsletterSubscriber } from "@/db/schema";
import { clientIpFrom, rateLimit } from "@/lib/utils/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Newsletter subscription endpoint (§7E of the final readiness instruction).
 *
 * HISTORY: the previous UI SIMULATED success with a client-side setTimeout
 * (fake feedback, no persistence); the first honest revision answered
 * 501 NEWSLETTER_NOT_CONFIGURED because no storage was wired. The storage
 * backend IS available in this stack (SQLite via Prisma), so subscriptions
 * are now PERSISTED FOR REAL:
 *
 *   1. server-side validation (same contract as the client),
 *   2. per-IP rate limiting (anti-abuse budget),
 *   3. idempotent persistence in the NewsletterSubscriber table —
 *      re-subscribing an existing address re-activates it,
 *   4. an honest error contract on storage failure (503),
 *      rate limiting (429) and invalid input (400). The UI renders
 *      every branch truthfully — there is no fake success path.
 *
 * When a mailing/CRM provider is later chosen, a forwarder can be added
 * after the upsert without changing the client contract.
 */

const subscribeSchema = z.object({
  // Owner round 7 §12 — standard Latin email only (mirrors the client
  // pattern; Arabic-script letters cannot match, so a Persian-looking
  // address is rejected server-side too).
  email: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(
      /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/,
    ),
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

  // Real persistence (§7E): SQLite storage is available, so the validated
  // address is stored. Idempotent upsert keeps repeat submissions safe.
  try {
    await db
      .insert(newsletterSubscriber)
      .values({ email: parsed.data.email })
      .onConflictDoUpdate({
        target: newsletterSubscriber.email,
        set: { active: true },
      });
  } catch (error) {
    // Honest failure: never fake a success when persistence broke.
    console.error("[newsletter] persistence failed:", error);
    return NextResponse.json(
      { ok: false, error: "NEWSLETTER_UNAVAILABLE" },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
