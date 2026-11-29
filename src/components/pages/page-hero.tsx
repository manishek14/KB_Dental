import { ChevronLeft, ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";

/**
 * Dark-green page hero with breadcrumb, gold accents and fade-up entrance.
 * Used by every inner page (services, about, doctors, gallery, news, contact).
 */
export async function PageHero({
  title,
  subtitle,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
}) {
  const t = await getTranslations("pages.common");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <section className="relative overflow-hidden bg-primary-dark">
      {/* Decorative layers */}
      <div
        aria-hidden="true"
        className="pattern-dots absolute inset-0 opacity-20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 start-1/3 size-[28rem] rounded-full bg-gold/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -start-24 size-72 rounded-full bg-gold/5 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-background to-transparent"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-36 sm:px-6 sm:pb-24 sm:pt-44">
        <nav
          aria-label="Breadcrumb"
          className="animate-fade-up mb-5 flex items-center gap-1.5 text-sm"
        >
          <Link
            href="/"
            className="text-white/65 transition-colors duration-300 ease-smooth hover:text-gold"
          >
            {t("breadcrumbHome")}
          </Link>
          <ForwardIcon className="size-3.5 text-gold/70" aria-hidden="true" />
          <span className="text-gold" aria-current="page">
            {title}
          </span>
        </nav>

        {eyebrow ? (
          <p className="animate-fade-up-delay-1 mb-3 text-sm font-bold tracking-wide text-gold">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="animate-fade-up-delay-1 max-w-3xl text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.15]">
          {title}
        </h1>
        <span
          aria-hidden="true"
          className="animate-fade-up-delay-2 mt-7 block h-1 w-20 rounded-full bg-linear-to-r from-gold to-transparent shadow-[0_0_14px_rgba(212,175,55,0.45)]"
        />
        {subtitle ? (
          <p className="animate-fade-up-delay-2 mt-6 max-w-2xl text-base leading-relaxed text-white/70 sm:text-lg">
            {subtitle}
          </p>
        ) : null}
      </div>
    </section>
  );
}
