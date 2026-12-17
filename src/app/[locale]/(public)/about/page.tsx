import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  FileCheck2,
  Flower2,
  Gem,
  HeartHandshake,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localeAlternates } from "@/lib/utils/site-url";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { CtaBand } from "@/components/pages/cta-band";
import { PageHero } from "@/components/pages/page-hero";
import { Reveal } from "@/components/home/reveal";
import { StatsBand } from "@/components/home/stats-counter";
import { SectionHeading } from "@/components/shared/section-heading";

const valueIcons = [Gem, FileCheck2, Flower2, HeartHandshake] as const;


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.about" });
  return {
    title: t("title"),
    description: t("subtitle"),
    // Per-page canonical + hreflang (never inherit the bare-root one).
    alternates: localeAlternates(locale, "/about"),
  };
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.about" });
  const th = await getTranslations({ locale, namespace: "home.about" });
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const valueItems = t.raw("values.items") as {
    title: string;
    description: string;
  }[];
  const timelineItems = t.raw("timeline.items") as {
    year: string;
    title: string;
    description: string;
  }[];

  return (
    <>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      {/* Intro split */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <Reveal className="reveal-start relative">
            <div className="relative">
              {/* Offset gold frame */}
              <div
                aria-hidden="true"
                className="absolute -bottom-4 -start-4 h-full w-full rounded-card border border-gold/30 sm:-bottom-5 sm:-start-5"
              />
              <div className="relative aspect-[4/3] overflow-hidden rounded-card shadow-card">
                <Image
                  src="/images/hero-clinic.png"
                  alt={t("introTitle")}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-primary-dark/60 via-transparent to-transparent"
                />
              </div>
              {/* Experience badge */}
              <div className="absolute -bottom-8 end-6 flex flex-col items-center rounded-card border border-gold/40 bg-card/95 px-6 py-4 text-center shadow-gold backdrop-blur-sm">
                <span className="text-2xl font-black text-gold">
                  {th("badgeTitle")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {th("badgeSubtitle")}
                </span>
              </div>
            </div>
          </Reveal>

          <Reveal className="flex flex-col gap-5">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-gold">
              {t("introEyebrow")}
            </span>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
              {t("introTitle")}
            </h2>
            <span
              aria-hidden="true"
              className="h-1 w-16 rounded-full bg-linear-to-r from-gold to-gold-soft shadow-[0_0_14px_rgba(212,175,55,0.45)]"
            />
            <p className="leading-relaxed text-muted-foreground sm:text-lg">
              {t("p1")}
            </p>
            <p className="leading-relaxed text-muted-foreground">{t("p2")}</p>
          </Reveal>
        </div>
      </section>

      {/* Stats */}
      <section className="pb-20 sm:pb-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <StatsBand />
          </Reveal>
        </div>
      </section>

      {/* Values */}
      <section className="bg-card/30 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <SectionHeading
              eyebrow={t("values.eyebrow")}
              title={t("values.title")}
            />
          </Reveal>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {valueItems.map((item, i) => {
              const Icon = valueIcons[i % valueIcons.length];
              return (
                <Reveal key={item.title} delay={(i % 4) * 120}>
                  <div className="group flex h-full flex-col gap-4 rounded-card border border-border/70 bg-card p-7 transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1.5 hover:border-gold/40 hover:shadow-gold">
                    <span className="flex size-12 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30 transition-[background-color] duration-300 ease-smooth group-hover:bg-gold">
                      <Icon
                        strokeWidth={1.5}
                        className="size-6 text-gold transition-colors duration-300 ease-smooth group-hover:text-gold-contrast"
                        aria-hidden="true"
                      />
                    </span>
                    <h3 className="font-extrabold">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <Reveal>
            <SectionHeading
              eyebrow={t("timeline.eyebrow")}
              title={t("timeline.title")}
            />
          </Reveal>
          <div className="relative ms-2 flex flex-col gap-10 border-s border-border/80 ps-8 sm:ms-6 sm:ps-10">
            {timelineItems.map((item, i) => (
              <Reveal key={item.year} delay={i * 100}>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -start-[41px] top-1 size-3.5 rounded-full bg-gold ring-4 ring-gold/20 sm:-start-[45px]"
                  />
                  <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1 text-sm font-black text-gold">
                    {item.year}
                  </span>
                  <h3 className="mt-3 text-lg font-extrabold">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Team teaser */}
      <section className="pb-20 sm:pb-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <div className="relative overflow-hidden rounded-card border border-gold/25 bg-linear-to-br from-primary via-primary to-primary-dark p-8 shadow-card sm:p-10">
              <div
                aria-hidden="true"
                className="pattern-dots absolute inset-0 opacity-20"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-20 start-1/4 size-72 rounded-full bg-gold/15 blur-3xl"
              />
              <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
                <div className="flex max-w-xl flex-col gap-2">
                  <h2 className="text-2xl font-black text-white sm:text-3xl">
                    {t("teamCtaTitle")}
                  </h2>
                  <p className="text-white/70">{t("teamCtaSub")}</p>
                </div>
                <Link
                  href="/doctors"
                  // Anchor CTA hooked into the shared mobile Glass system.
                  data-mgb=""
                  data-variant="gold"
                  className="inline-flex items-center gap-2 rounded-input bg-gold px-6 py-3 text-sm font-bold text-gold-contrast shadow-gold transition-[transform,background-color,box-shadow] duration-300 ease-smooth hover:-translate-y-0.5 hover:bg-gold-soft hover:shadow-gold-lg"
                >
                  {t("teamCtaButton")}
                  <ForwardIcon className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
