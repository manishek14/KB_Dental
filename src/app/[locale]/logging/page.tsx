import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoggingViewer } from "@/components/dev/logging-viewer";
import { isDevPhase, isViewerEnvUnlocked } from "@/lib/dev/log-store";
import { requireAdminUser } from "@/lib/auth/session";
import { routing, rtlLocales } from "@/i18n/routing";

/**
 * /{locale}/logging — clinic log viewer for the owner.
 *
 * Default filter in the viewer: error + warning only.
 *
 * Owner-safe access policy (never a wide-open public dump):
 *   - DISABLE_DEV_LOGGING=1 -> hard off (404 everywhere)
 *   - development builds -> open (developer tool)
 *   - production -> visible only to an authenticated admin session
 *     (requireAdminUser), or when ENABLE_DEV_LOGGING=1 is set on the host
 *
 * Needs the request cookies (admin session check), so the page is dynamic.
 *
 * Owner round (2026-12-29, §4): the 404 shell must never advertise the
 * gated route. The document title is gate-aware — the «لاگ‌های توسعه»
 * title renders ONLY when the gate would actually pass (dev build, env
 * unlock, or a real admin session); anonymous production visitors get the
 * neutral localized «یافت نشد» title while the body renders the standard
 * not-found page. The title check runs the same predicates as the page
 * itself (cookies() is available in generateMetadata), so the tab can no
 * longer disagree with the body.
 */
export const dynamic = "force-dynamic";

async function loggingGateOpen(locale: string): Promise<boolean> {
  if (!routing.locales.includes(locale as "fa")) return false;
  if (process.env.DISABLE_DEV_LOGGING === "1") return false;
  if (isDevPhase() || isViewerEnvUnlocked()) return true;
  return (await requireAdminUser()) !== null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const open = await loggingGateOpen(locale);
  return {
    title: open ? "لاگ‌های توسعه" : "۴۰۴ — یافت نشد",
    robots: { index: false, follow: false },
  };
}

export default async function LoggingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!(await loggingGateOpen(locale))) notFound();

  const dir = (rtlLocales as readonly string[]).includes(locale) ? "rtl" : "ltr";

  return (
    <main dir={dir} lang={locale} className="min-h-screen bg-background">
      <LoggingViewer />
    </main>
  );
}
