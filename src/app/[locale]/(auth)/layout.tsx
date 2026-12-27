import { ShieldCheck, Sparkles, Gem, CalendarCheck, Home } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/shared/logo";

/**
 * Luxury auth layout — split screen with the dark-green brand panel and
 * the form area. Used by /login and /register for every locale (fa/en/ar).
 */
export default async function AuthLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "auth.brand" });
  const tAuth = await getTranslations({ locale, namespace: "auth" });

  const bullets = [
    { icon: ShieldCheck, label: t("bullet1") },
    { icon: CalendarCheck, label: t("bullet2") },
    { icon: Gem, label: t("bullet3") },
  ];

  return (
    <div className="grid min-h-screen grid-cols-1 bg-background lg:grid-cols-2">
      {/* Brand panel */}
      <div
        aria-hidden="true"
        className="relative hidden overflow-hidden bg-primary lg:flex lg:flex-col lg:justify-between"
      >
        {/* Decorative glows */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 -start-24 size-96 rounded-full bg-gold/10 blur-3xl" />
          <div className="absolute bottom-0 -end-32 size-[28rem] rounded-full bg-gold/5 blur-3xl" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-linear-to-r from-transparent via-gold/40 to-transparent" />
        </div>

        <div className="relative z-10 p-10 xl:p-14">
          <Logo tone="light" />
        </div>

        <div className="relative z-10 px-10 pb-10 xl:px-14">
          <p className="max-w-md text-3xl font-black leading-snug text-white xl:text-4xl">
            {t("headline")}
          </p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/70">
            {t("subline")}
          </p>

          <ul className="mt-10 space-y-4">
            {bullets.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gold/10">
                  <Icon className="size-5 text-gold" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-white/85">
                  {label}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 flex items-center gap-2 px-10 pb-8 text-xs text-white/50 xl:px-14">
          <Sparkles className="size-3.5 text-gold" aria-hidden="true" />
          {t("footer")}
        </div>
      </div>

      {/* Form panel */}
      <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-md">
          {/* Hotfix §5 — «بازگشت به صفحه اصلی» above the card: visible on
              mobile without scrolling past the fold, one control serves
              /login AND /register in every locale. */}
          <Link
            href="/"
            className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-border/60 bg-card/70 px-4 text-sm font-semibold text-muted-foreground backdrop-blur-sm transition-colors duration-200 hover:border-gold/50 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.98]"
          >
            <Home className="size-4" aria-hidden="true" />
            {tAuth("backToHome")}
          </Link>
          {children}
        </div>
      </div>
    </div>
  );
}
