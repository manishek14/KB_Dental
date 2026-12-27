import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localeAlternates } from "@/lib/utils/site-url";
import { getDirection } from "@/i18n/routing";
import { getClinicServices } from "@/lib/clinic-directory";
import { pickLocalized } from "@/lib/utils/localize";
import { CtaBand } from "@/components/pages/cta-band";
import { PageHero } from "@/components/pages/page-hero";
import { ServiceBookCta } from "@/components/pages/service-book-cta";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { ServiceIcon } from "@/components/shared/service-icon";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.services" });
  return {
    title: t("title"),
    description: t("subtitle"),
    // Per-page canonical + hreflang (never inherit the bare-root one).
    alternates: localeAlternates(locale, "/services"),
  };
}

export default async function ServicesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.services" });
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  // Audit §3: public list reads the SAME Orchard source the booking form
  // relies on — an admin-created/edited service appears here instantly.
  // status !== 200 means Orchard is unavailable: the grid stays empty but the
  // booking form will show a real availability error (never a fake
  // "no services" state mixed into a healthy page).
  const { status, services } = await getClinicServices();
  const servicesUnavailable = status !== 200;

  const processSteps = t.raw("process.steps") as {
    title: string;
    description: string;
  }[];
  const numberFormat = new Intl.NumberFormat(locale);

  return (
    <>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      {/* Services grid */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {services.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">
              {servicesUnavailable ? t("unavailable") : t("empty")}
            </p>
          ) : (
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {services.map((service, i) => {
                const title = pickLocalized(service, "title", locale);
                const description = pickLocalized(service, "desc", locale);
                return (
                  <Reveal key={service.contentItemId} delay={(i % 3) * 120}>
                    <Card className="group relative h-full overflow-hidden border-border/70 transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-2 hover:border-gold/50 hover:shadow-gold-lg">
                      <span
                        aria-hidden="true"
                        className="absolute -end-12 -top-12 size-36 rounded-full bg-gold/15 opacity-0 blur-2xl transition-opacity duration-300 ease-smooth group-hover:opacity-100"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-px origin-center scale-x-0 bg-linear-to-r from-transparent via-gold to-transparent transition-transform duration-300 ease-smooth group-hover:scale-x-100"
                      />
                      <CardContent className="relative flex h-full flex-col gap-5 p-7 sm:p-8">
                        <span className="flex size-16 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30 transition-[transform,background-color,box-shadow] duration-300 ease-smooth group-hover:scale-105 group-hover:bg-gold group-hover:shadow-gold">
                          <ServiceIcon
                            name={service.icon || "Sparkles"}
                            className="size-7 text-gold transition-colors duration-300 ease-smooth group-hover:text-gold-contrast sm:size-8"
                          />
                        </span>
                        <h2 className="text-xl font-extrabold transition-colors duration-300 ease-smooth group-hover:text-gold">
                          {title}
                        </h2>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {description}
                        </p>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
                          {service.durationMinutes ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-muted-foreground">
                              <Clock
                                className="size-3.5 text-gold"
                                aria-hidden="true"
                              />
                              {t("duration", { n: service.durationMinutes })}
                            </span>
                          ) : (
                            <span />
                          )}
                          {/* Owner round §7 — «رزرو این خدمت» pre-selects THIS
                              service in the booking form: the client island
                              stashes the Orchard contentItemId in
                              sessionStorage; the home anchor controller
                              relays it to the booking form (same pattern as
                              the doctor CTA), then scrolls to #appointment. */}
                          <ServiceBookCta
                            serviceId={service.contentItemId}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold transition-[gap,color] duration-300 ease-smooth hover:gap-2.5 hover:text-gold-soft"
                          >
                            {t("book")}
                            <ForwardIcon
                              className="size-4"
                              aria-hidden="true"
                            />
                          </ServiceBookCta>
                        </div>
                      </CardContent>
                    </Card>
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Treatment journey */}
      <section className="bg-card/30 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <SectionHeading
              eyebrow={t("process.eyebrow")}
              title={t("process.title")}
              subtitle={t("process.subtitle")}
            />
          </Reveal>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {processSteps.map((step, i) => (
              <Reveal key={step.title} delay={(i % 4) * 120}>
                <div className="relative flex h-full flex-col gap-3 rounded-card border border-border/70 bg-card p-7 transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1.5 hover:border-gold/40 hover:shadow-gold">
                  <span className="flex size-11 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-lg font-black text-gold">
                    {numberFormat.format(i + 1)}
                  </span>
                  <h3 className="font-extrabold">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
