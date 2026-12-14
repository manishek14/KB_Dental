import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarPlus,
  Clock,
  MapPin,
  Phone,
  Sparkles,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Reveal } from "@/components/home/reveal";
import { AppointmentForm } from "@/components/forms/appointment-form";
import { Card, CardContent } from "@/components/ui/card";

export async function FinalCtaSection() {
  const t = await getTranslations("home.cta");
  const tc = await getTranslations("contact");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section
      id="appointment"
      className="relative scroll-mt-24 overflow-hidden py-24 sm:py-32"
    >
      {/* Premium dark band */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-br from-primary-dark via-primary to-primary-light/80"
      />
      <div
        aria-hidden="true"
        className="pattern-dots absolute inset-0 opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 start-1/4 size-96 rounded-full bg-gold/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -end-24 size-96 rounded-full bg-gold/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-start gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          {/* CTA copy + contact info */}
          <div className="flex flex-col items-start gap-7">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-gold">
                <Sparkles className="size-3.5" aria-hidden="true" />
                {t("eyebrow")}
              </span>
              <h2 className="mt-4 text-3xl font-extrabold leading-[1.3] tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
                {t("title")}
              </h2>
              <p className="mt-4 max-w-xl leading-relaxed text-white/75">
                {t("subtitle")}
              </p>
            </Reveal>

            <Reveal delay={120}>
              <ul className="flex flex-wrap gap-3">
                {t.raw("guarantees").map((guarantee: string) => (
                  <li
                    key={guarantee}
                    className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-4 py-2 text-sm font-semibold text-gold"
                  >
                    <BadgeCheck className="size-4" aria-hidden="true" />
                    {guarantee}
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={200} className="w-full">
              <Card id="contact" className="w-full scroll-mt-28 border-gold/20 bg-primary-dark/60 backdrop-blur-md">
                <CardContent className="flex flex-col gap-4 p-6 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                      <Phone className="size-5 text-gold" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs text-white/60">{tc("phone")}</p>
                      <p dir="ltr" className="font-bold text-white">
                        {tc("phoneValue")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                      <MapPin className="size-5 text-gold" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs text-white/60">{tc("address")}</p>
                      <p className="font-bold text-white">{tc("addressValue")}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                      <Clock className="size-5 text-gold" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs text-white/60">{tc("hours")}</p>
                      <p className="font-bold text-white">{tc("hoursValue")}</p>
                    </div>
                  </div>
                  <Link
                    href="/services"
                    className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-gold transition-[gap,color] duration-300 ease-smooth hover:gap-2.5 hover:text-gold-soft"
                  >
                    {t("eyebrow")}
                    <ForwardIcon className="size-4" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            </Reveal>
          </div>

          {/* Booking form — the wrapper uses dark-tinted glass (NOT
              bg-background, which flips light and stranded its white text
              on a light card in light mode). The dark band is a brand
              constant, so the glass on it stays dark-tinted in BOTH themes
              and the white heading keeps proper contrast (audit §6). */}
          <Reveal delay={150} variant="start">
            <div className="rounded-card border border-gold/25 bg-primary-dark/60 p-5 shadow-card backdrop-blur-md sm:p-7">
              <h3 className="mb-1 flex items-center gap-2 text-xl font-extrabold text-white">
                <CalendarPlus className="size-5 text-gold" aria-hidden="true" />
                {t("eyebrow")}
              </h3>
              <p className="mb-5 text-sm leading-relaxed text-white/70">
                {t("subtitle")}
              </p>
              <AppointmentForm />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
