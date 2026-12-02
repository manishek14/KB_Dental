import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  HeartHandshake,
  Microscope,
} from "lucide-react";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Reveal } from "@/components/home/reveal";
import { StatsBand } from "@/components/home/stats-counter";
import { Button } from "@/components/ui/button";
import { whyFeatureKeys } from "@/lib/utils/constants";

const whyIcons = {
  experts: Award,
  equipment: Microscope,
  booking: CalendarCheck,
  aftercare: HeartHandshake,
} as const;

export async function AboutSection() {
  const t = await getTranslations("home.about");
  const tw = await getTranslations("why");
  const locale = await getLocale();
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section id="about" className="relative scroll-mt-24 overflow-hidden bg-card/30 py-24 sm:py-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -end-32 top-1/3 size-96 rounded-full bg-primary-light/25 blur-3xl"
      />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          {/* Visual */}
          <Reveal variant="start" className="relative order-1">
            <div
              aria-hidden="true"
              className="pattern-dots absolute -top-8 -start-8 size-40 opacity-60"
            />
            <div className="relative overflow-hidden rounded-card shadow-card ring-1 ring-gold/20">
              <Image
                src="/images/hero-clinic.png"
                alt={t("title")}
                width={1024}
                height={768}
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="h-auto w-full object-cover transition-transform duration-300 ease-smooth hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-t from-primary-dark/60 via-transparent to-transparent"
              />
            </div>
            {/* Floating experience badge */}
            <div className="absolute -bottom-8 end-6 flex items-center gap-3 rounded-card border border-gold/30 bg-card/95 px-5 py-4 shadow-card backdrop-blur animate-float-soft">
              <span className="flex size-12 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/40">
                <Award className="size-6 text-gold" aria-hidden="true" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-base font-extrabold text-gold">
                  {t("badgeTitle")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t("badgeSubtitle")}
                </span>
              </span>
            </div>
          </Reveal>

          {/* Content */}
          <div className="order-2 flex flex-col items-start gap-6">
            <Reveal>
              <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-gold">
                {t("eyebrow")}
              </span>
            </Reveal>
            <Reveal delay={80}>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {t("title")}
              </h2>
              <p className="mt-3 leading-relaxed text-muted-foreground sm:text-lg">
                {t("subtitle")}
              </p>
            </Reveal>
            <Reveal delay={160}>
              <p className="leading-relaxed text-muted-foreground">{t("text1")}</p>
              <p className="mt-3 leading-relaxed text-muted-foreground">{t("text2")}</p>
            </Reveal>
            <Reveal delay={240} className="w-full">
              <ul className="grid w-full gap-3 sm:grid-cols-2">
                {whyFeatureKeys.map((key) => {
                  const Icon = whyIcons[key];
                  return (
                    <li
                      key={key}
                      className="group flex items-start gap-3 rounded-input border border-border/60 bg-background/40 p-3.5 transition-[border-color,background-color] duration-300 ease-smooth hover:border-gold/40 hover:bg-card"
                    >
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30 transition-colors duration-300 group-hover:bg-gold">
                        <Icon
                          className="size-4.5 text-gold transition-colors duration-300 group-hover:text-gold-contrast"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="flex flex-col gap-0.5">
                        <span className="text-sm font-bold">{tw(`${key}.title`)}</span>
                        <span className="text-xs leading-relaxed text-muted-foreground">
                          {tw(`${key}.description`)}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Reveal>
            <Reveal delay={320}>
              <Button asChild size="lg" variant="gold">
                <Link href="/#appointment">
                  <CheckCircle2 className="me-2 size-5" aria-hidden="true" />
                  {t("cta")}
                </Link>
              </Button>
            </Reveal>
          </div>
        </div>

        {/* Animated statistics */}
        <Reveal delay={100} className="mt-20 sm:mt-24">
          <StatsBand />
        </Reveal>
      </div>
    </section>
  );
}
