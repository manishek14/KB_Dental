import { ArrowLeft, ArrowRight, Phone } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { clinicContact } from "@/lib/utils/constants";
import { Button } from "@/components/ui/button";

/**
 * Reusable bottom-of-page booking CTA band (deep green + gold).
 */
export async function CtaBand() {
  const t = await getTranslations("pages.common.bookCta");
  const tc = await getTranslations("contact");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-card border border-gold/25 bg-linear-to-br from-primary via-primary to-primary-dark p-8 shadow-card sm:p-12">
          <div
            aria-hidden="true"
            className="pattern-dots absolute inset-0 opacity-20"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 end-16 size-72 rounded-full bg-gold/15 blur-3xl"
          />

          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="flex max-w-2xl flex-col gap-3">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-gold">
                {t("eyebrow")}
              </span>
              <h2 className="text-2xl font-black text-white sm:text-3xl">
                {t("title")}
              </h2>
              <p className="leading-relaxed text-white/70">{t("subtitle")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                asChild
                variant="gold"
                className="font-bold shadow-gold transition-[background-color,box-shadow] duration-200 ease-smooth"
              >
                <Link href="/#appointment">
                  {t("button")}
                  <ForwardIcon className="ms-2 size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/25 bg-white/5 font-bold text-white hover:bg-white/10 hover:text-white"
              >
                <a href={`tel:${clinicContact.phoneE164}`}>
                  <Phone className="me-2 size-4 text-gold" aria-hidden="true" />
                  <span dir="ltr">{tc("phoneValue")}</span>
                </a>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
