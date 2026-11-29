import Image from "next/image";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  Baby,
  CalendarCheck,
  CalendarPlus,
  Clock,
  HeartHandshake,
  MapPin,
  Microscope,
  Phone,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { AppointmentForm } from "@/components/forms/appointment-form";
import { SectionHeading } from "@/components/shared/section-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { serviceOptions, whyFeatureKeys } from "@/lib/utils/constants";

const serviceIcons = {
  implant: Stethoscope,
  orthodontics: Smile,
  endodontics: Activity,
  cosmetic: Sparkles,
  pediatric: Baby,
  preventive: ShieldCheck,
} as const;

const whyIcons = {
  experts: Award,
  equipment: Microscope,
  booking: CalendarCheck,
  aftercare: HeartHandshake,
} as const;

const statKeys = ["patients", "experience", "specialists", "satisfaction"] as const;

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "home" });
  const ts = await getTranslations({ locale, namespace: "services" });
  const tw = await getTranslations({ locale, namespace: "why" });
  const tct = await getTranslations({ locale, namespace: "contact" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 start-1/4 size-96 rounded-full bg-gold/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -end-24 size-80 rounded-full bg-primary-light/30 blur-3xl"
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2">
          <div className="animate-fade-up flex flex-col gap-6">
            <Badge
              variant="outline"
              className="w-fit gap-1.5 border-gold/40 bg-gold/10 px-4 py-1.5 text-gold"
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              {t("badge")}
            </Badge>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              {t("heroTitleStart")}{" "}
              <span className="bg-linear-to-l from-gold to-gold-soft bg-clip-text text-transparent">
                {t("heroTitleHighlight")}
              </span>
            </h1>
            <p className="max-w-xl leading-relaxed text-muted-foreground">
              {t("heroSubtitle")}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="shadow-gold">
                <Link href="/#appointment">
                  <CalendarPlus className="me-2 size-5" aria-hidden="true" />
                  {t("ctaPrimary")}
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/#services">
                  {t("ctaSecondary")}
                  <ForwardIcon className="ms-2 size-5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="animate-fade-up-delay-2 relative">
            <div className="relative aspect-[4/3] overflow-hidden rounded-card shadow-card ring-1 ring-gold/20">
              <Image
                src="/images/hero-clinic.png"
                alt={t("heroImageAlt")}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-t from-background/50 via-transparent to-transparent"
              />
            </div>
            <div className="absolute -bottom-6 start-6 rounded-card border border-gold/30 bg-card/95 px-5 py-3 shadow-card backdrop-blur">
              <p className="text-xs text-muted-foreground">
                {t("stats.satisfaction.label")}
              </p>
              <p className="text-xl font-extrabold text-gold">
                {t("stats.satisfaction.value")}
              </p>
            </div>
          </div>
        </div>

        {/* Stats strip */}
        <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <dl className="animate-fade-up-delay-3 grid grid-cols-2 gap-6 rounded-card border border-border/60 bg-card/50 p-6 shadow-soft sm:grid-cols-4">
            {statKeys.map((key) => (
              <div
                key={key}
                className="flex flex-col items-center gap-1 text-center"
              >
                <dd className="order-1 text-2xl font-extrabold text-gold sm:text-3xl">
                  {t(`stats.${key}.value`)}
                </dd>
                <dt className="order-2 text-sm text-muted-foreground">
                  {t(`stats.${key}.label`)}
                </dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="scroll-mt-20 bg-card/30 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            title={t("servicesTitle")}
            subtitle={t("servicesSubtitle")}
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {serviceOptions.map((key) => {
              const Icon = serviceIcons[key];
              return (
                <Card
                  key={key}
                  className="group transition-transform duration-300 ease-smooth hover:-translate-y-1"
                >
                  <CardContent className="flex flex-col gap-4 p-6">
                    <span className="flex size-12 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30 transition-colors duration-300 group-hover:bg-gold">
                      <Icon
                        className="size-6 text-gold transition-colors duration-300 group-hover:text-gold-contrast"
                        aria-hidden="true"
                      />
                    </span>
                    <h3 className="text-lg font-bold">{ts(`${key}.name`)}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {ts(`${key}.description`)}
                    </p>
                    <Link
                      href="/#appointment"
                      className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-gold transition-colors hover:text-gold-soft"
                    >
                      {tc("learnMore")}
                      <ForwardIcon className="size-4" aria-hidden="true" />
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why us */}
      <section id="why" className="scroll-mt-20 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t("whyTitle")} subtitle={t("whySubtitle")} />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {whyFeatureKeys.map((key) => {
              const Icon = whyIcons[key];
              return (
                <Card key={key}>
                  <CardContent className="flex flex-col gap-3 p-6">
                    <span className="flex size-12 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30">
                      <Icon className="size-6 text-gold" aria-hidden="true" />
                    </span>
                    <h3 className="font-bold">{tw(`${key}.title`)}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {tw(`${key}.description`)}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Appointment + contact */}
      <section
        id="appointment"
        className="scroll-mt-20 bg-card/30 py-16 sm:py-24"
      >
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div id="contact" className="scroll-mt-24 flex flex-col gap-6">
            <SectionHeading
              align="start"
              title={t("appointmentTitle")}
              subtitle={t("appointmentSubtitle")}
            />
            <Card>
              <CardContent className="flex flex-col gap-5 p-6 text-sm">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                    <Phone className="size-5 text-gold" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {tct("phone")}
                    </p>
                    <p dir="ltr" className="font-bold">
                      {tct("phoneValue")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                    <MapPin className="size-5 text-gold" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {tct("address")}
                    </p>
                    <p className="font-bold">{tct("addressValue")}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                    <Clock className="size-5 text-gold" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {tct("hours")}
                    </p>
                    <p className="font-bold">{tct("hoursValue")}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
          <AppointmentForm />
        </div>
      </section>
    </>
  );
}
