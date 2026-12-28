import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { eq } from "drizzle-orm";
import { db, dbReadSafe } from "@/lib/db";
import { reviewTokenUse } from "@/db/schema";
import { sha256Hex, verifyReviewToken } from "@/lib/review-token";
import { getStaffAppointment } from "@/lib/api/staff-appointments";
import { ReviewForm } from "@/components/pages/review-form";
import { ReviewTokenErrorCard } from "@/components/pages/review-token-error";

// Owner §4 — tokenized URLs are one-shot secret material: they must never be
// statically prerendered or cached (each request re-verifies the signature,
// the single-use ledger and the bound appointment's current status).
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.review" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Owner round §4 — tokenized review landing page (the future SMS discharge
 * link). Server-side verification chain:
 *   1. signature + expiry (HMAC, timingSafeEqual)
 *   2. single-use ledger (sha256(raw) present in ReviewTokenUse -> used)
 *   3. bound appointment still status "completed" (re-checked NOW — a link
 *      signed before a cancellation must stop working)
 * Each failure maps to a reason-specific localized glass error card; only
 * the fully-verified path renders the client review form.
 */
export default async function ReviewTokenPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.review" });

  const verification = verifyReviewToken(token);
  if (!verification.ok) {
    const message =
      verification.reason === "expired"
        ? t("expiredToken")
        : // malformed / bad_signature — same public answer, no crypto detail.
          t("invalidToken");
    return <ReviewTokenErrorCard message={message} backLabel={t("backHome")} />;
  }

  // Fail-soft: a degraded DB renders the "invalid" card instead of a 500 —
  // never worse than the plain error path, never breaks the layout.
  const consumed = await dbReadSafe(
    () =>
      db
        .select({ id: reviewTokenUse.id })
        .from(reviewTokenUse)
        .where(eq(reviewTokenUse.tokenHash, sha256Hex(token)))
        .get(),
    null
  );
  if (consumed) {
    return (
      <ReviewTokenErrorCard
        message={t("usedToken")}
        backLabel={t("backHome")}
      />
    );
  }

  // The bound appointment lives in ORCHARD (the backend that owns bookings;
  // Prisma PanelAppointment is empty in production). A lookup failure here
  // renders the "invalid" card instead of a 500 — never worse than the
  // plain error path, never breaks the layout.
  const lookup = await getStaffAppointment(
    verification.data.appointmentId
  );
  if (
    lookup.ok === false ||
    lookup.appointment.status.toLowerCase() !== "completed"
  ) {
    return (
      <ReviewTokenErrorCard
        message={t("invalidToken")}
        backLabel={t("backHome")}
      />
    );
  }

  return <ReviewForm token={token} />;
}
