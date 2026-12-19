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
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "لاگ‌های توسعه",
  robots: { index: false, follow: false },
};

export default async function LoggingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as "fa")) notFound();
  if (process.env.DISABLE_DEV_LOGGING === "1") notFound();

  const devOpen = isDevPhase() || isViewerEnvUnlocked();
  if (!devOpen && (await requireAdminUser()) === null) notFound();

  const dir = (rtlLocales as readonly string[]).includes(locale) ? "rtl" : "ltr";

  return (
    <main dir={dir} lang={locale} className="min-h-screen bg-background">
      <LoggingViewer />
    </main>
  );
}
