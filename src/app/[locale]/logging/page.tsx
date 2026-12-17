import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoggingViewer } from "@/components/dev/logging-viewer";
import { isDevPhase } from "@/lib/dev/log-store";
import { routing, rtlLocales } from "@/i18n/routing";

/**
 * /{locale}/logging — clinic development-phase log viewer.
 *
 * The owner asked for a single page showing every backend + frontend error
 * and warning (default filter: error + warning). Gated by the shared
 * isDevPhase() policy: closed by default on production hosts unless
 * ENABLE_DEV_LOGGING=1 is set, hard off with DISABLE_DEV_LOGGING=1.
 */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "لاگ‌های توسعه",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LoggingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as "fa")) notFound();
  if (!isDevPhase()) notFound();

  const dir = (rtlLocales as readonly string[]).includes(locale) ? "rtl" : "ltr";

  return (
    <main dir={dir} lang={locale} className="min-h-screen bg-background">
      <LoggingViewer />
    </main>
  );
}
