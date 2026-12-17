import {
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { ServiceIcon } from "@/components/shared/service-icon";
import { Card, CardContent } from "@/components/ui/card";
import { pickLocalized } from "@/lib/utils/localize";
import { serviceOptions } from "@/lib/utils/constants";
import { getClinicServices } from "@/lib/clinic-directory";

export async function ServicesSection() {
  const t = await getTranslations("home.services");
  const ts = await getTranslations("services");
  const tc = await getTranslations("common");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  /**
   * Audit §3 + P1: reads the SAME published Orchard services the /services
   * page, the admin panel and the booking form use (single source of truth).
   * In PRODUCTION a down/empty directory shows an availability notice —
   * fabricated static services are never displayed. The static fallback
   * copy exists for DEVELOPMENT only.
   */
  const { status, services } = await getClinicServices();
  const published = services.slice(0, 6);
  const isProduction = process.env.NODE_ENV === "production";
  const directoryDownOrEmpty = published.length === 0;

  const serviceCards = published.length
    ? published.map((service, i) => ({
        key: service.icon || serviceOptions[i % serviceOptions.length],
        name: pickLocalized(service, "title", locale),
        description: pickLocalized(service, "desc", locale),
      }))
    : !isProduction
      ? serviceOptions.map((key) => ({
          key,
          name: ts(`${key}.name`),
          description: ts(`${key}.description`),
        }))
      : [];

  return (
    <section
      id="services"
      className="relative scroll-mt-24 py-24 sm:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -start-32 top-24 size-96 rounded-full bg-gold/5 blur-3xl"
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <SectionHeading
            // Phase 20 §2: «خدمات ما» eyebrow badge removed
            title={t("title")}
            subtitle={t("subtitle")}
          />
        </Reveal>

        <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
          {serviceCards.map((service, i) => {
            return (
              <Reveal key={service.name} delay={(i % 3) * 120}>
                <Card className="group relative h-full overflow-hidden border-border/70 transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/50 hover:shadow-gold-lg">
                  <span
                    aria-hidden="true"
                    className="absolute -end-12 -top-12 size-36 rounded-full bg-gold/15 opacity-0 blur-2xl transition-opacity duration-300 ease-smooth group-hover:opacity-100"
                  />
                  {/* Faint gold hairline on top edge revealed on hover */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-px origin-center scale-x-0 bg-linear-to-r from-transparent via-gold to-transparent transition-transform duration-300 ease-smooth group-hover:scale-x-100"
                  />
                  <CardContent className="relative flex h-full flex-col gap-5 p-7 sm:p-8">
                    <span className="flex size-16 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30 transition-[transform,background-color,box-shadow] duration-300 ease-smooth group-hover:scale-105 group-hover:bg-gold group-hover:shadow-gold">
                      <ServiceIcon
                        name={service.key}
                        className="size-7 text-gold transition-colors duration-300 ease-smooth group-hover:text-gold-contrast sm:size-8"
                      />
                    </span>
                    <h3 className="text-xl font-extrabold transition-colors duration-300 ease-smooth group-hover:text-gold">
                      {service.name}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {service.description}
                    </p>
                    <Link
                      href="/services"
                      // Comfortable tap target: padding expands the touch
                      // area (~44px) without shifting the visual baseline.
                      className="mt-auto inline-flex min-h-11 items-center gap-1.5 self-start rounded-input px-1 pt-1 text-sm font-semibold text-gold transition-colors duration-300 ease-smooth hover:text-gold-soft"
                    >
                      {tc("learnMore")}
                      <ForwardIcon className="size-4" aria-hidden="true" />
                    </Link>
                  </CardContent>
                </Card>
              </Reveal>
            );
          })}
        </div>

        {directoryDownOrEmpty && serviceCards.length === 0 ? (
          <p
            role="status"
            className="mt-8 rounded-card border border-dashed border-border/70 bg-card/50 p-6 text-center text-sm leading-relaxed text-muted-foreground"
          >
            {ts("unavailable")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
