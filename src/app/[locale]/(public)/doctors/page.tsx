import Image from "next/image";
import { CalendarPlus, Stethoscope } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localeAlternates } from "@/lib/utils/site-url";
import { Link } from "@/i18n/navigation";
import { getClinicDoctors } from "@/lib/clinic-directory";
import { pickLocalized } from "@/lib/utils/localize";
import { CtaBand } from "@/components/pages/cta-band";
import { PageHero } from "@/components/pages/page-hero";
import { Reveal } from "@/components/home/reveal";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.doctors" });
  return {
    title: t("title"),
    description: t("subtitle"),
    // Per-page canonical + hreflang (never inherit the bare-root one).
    alternates: localeAlternates(locale, "/doctors"),
  };
}

export default async function DoctorsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.doctors" });

  // Audit §3: public list reads the SAME Orchard source the booking form
  // relies on. Doctors WITHOUT a linked account (bookable: false) are shown
  // as directory members — booking stays reserved to linked accounts.
  const { status, doctors } = await getClinicDoctors();
  const doctorsUnavailable = status !== 200;

  const fallbackImages = [
    "/images/doctor-1.png",
    "/images/doctor-2.png",
    "/images/doctor-3.png",
    "/images/doctor-4.png",
  ];

  return (
    <>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {doctors.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">
              {doctorsUnavailable ? t("unavailable") : t("empty")}
            </p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
              {doctors.map((doctor, i) => {
                const name = pickLocalized(doctor, "name", locale);
                const specialty = pickLocalized(doctor, "specialty", locale);
                const bio = pickLocalized(doctor, "bio", locale);
                return (
                  <Reveal key={doctor.contentItemId} delay={(i % 4) * 120}>
                    <article className="group flex h-full flex-col overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-2 hover:border-gold/40 hover:shadow-gold">
                      <div className="relative aspect-[3/4] overflow-hidden">
                        <Image
                          src={doctor.photoUrl || fallbackImages[i % fallbackImages.length]}
                          alt={name}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                          className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-linear-to-t from-primary-dark/95 via-primary-dark/20 to-transparent"
                        />
                        <span className="absolute start-4 top-4 inline-flex max-w-[85%] items-center gap-1.5 rounded-full border border-gold/40 bg-black/40 px-3 py-1 text-[11px] font-semibold text-gold backdrop-blur-sm">
                          <Stethoscope className="size-3.5" aria-hidden="true" />
                          <span className="truncate">{specialty}</span>
                        </span>
                      </div>

                      <div className="relative -mt-9 flex flex-1 flex-col gap-1.5 px-5 pb-5">
                        <h2 className="text-lg font-extrabold text-white drop-shadow-sm">
                          {name}
                        </h2>
                        <p className="text-sm font-semibold text-gold">
                          {specialty}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {bio}
                        </p>
                        <Button
                          asChild
                          variant="outline"
                          className="mt-4 w-full border-gold/40 font-bold text-gold hover:bg-gold hover:text-gold-contrast"
                        >
                          <Link href="/#appointment">
                            <CalendarPlus
                              className="me-2 size-4"
                              aria-hidden="true"
                            />
                            {t("book")}
                          </Link>
                        </Button>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <CtaBand />
    </>
  );
}
