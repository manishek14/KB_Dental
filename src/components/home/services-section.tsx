import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Baby,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { Card, CardContent } from "@/components/ui/card";
import { serviceOptions } from "@/lib/utils/constants";

const serviceIcons = {
  implant: Stethoscope,
  orthodontics: Smile,
  endodontics: Activity,
  cosmetic: Sparkles,
  pediatric: Baby,
  preventive: ShieldCheck,
} as const;

export async function ServicesSection() {
  const t = await getTranslations("home.services");
  const ts = await getTranslations("services");
  const tc = await getTranslations("common");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section
      id="services"
      className="relative scroll-mt-24 py-20 sm:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -start-32 top-24 size-96 rounded-full bg-gold/5 blur-3xl"
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <SectionHeading
            eyebrow={t("eyebrow")}
            title={t("title")}
            subtitle={t("subtitle")}
          />
        </Reveal>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {serviceOptions.map((key, i) => {
            const Icon = serviceIcons[key];
            return (
              <Reveal key={key} delay={(i % 3) * 120}>
                <Card className="group relative h-full overflow-hidden border-border/70 transition-all duration-500 ease-smooth hover:-translate-y-2 hover:border-gold/40 hover:shadow-gold">
                  <span
                    aria-hidden="true"
                    className="absolute -end-10 -top-10 size-28 rounded-full bg-gold/10 opacity-0 blur-2xl transition-opacity duration-500 ease-smooth group-hover:opacity-100"
                  />
                  <CardContent className="relative flex h-full flex-col gap-4 p-6 sm:p-7">
                    <span className="flex size-14 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30 transition-all duration-500 ease-smooth group-hover:bg-gold group-hover:shadow-gold">
                      <Icon
                        className="size-7 text-gold transition-colors duration-500 ease-smooth group-hover:text-gold-contrast"
                        aria-hidden="true"
                      />
                    </span>
                    <h3 className="text-xl font-bold transition-colors duration-300 ease-smooth group-hover:text-gold">
                      {ts(`${key}.name`)}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {ts(`${key}.description`)}
                    </p>
                    <Link
                      href="/#appointment"
                      className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-gold transition-all duration-300 ease-smooth hover:gap-2.5 hover:text-gold-soft"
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
      </div>
    </section>
  );
}
