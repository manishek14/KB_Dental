import Image from "next/image";
import { Stethoscope } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { pickLocalized } from "@/lib/utils/localize";
import { getClinicDoctors } from "@/lib/clinic-directory";
import { Link } from "@/i18n/navigation";

const doctorImages = [
  "/images/doctor-1.png",
  "/images/doctor-2.png",
  "/images/doctor-3.png",
  "/images/doctor-4.png",
];

/**
 * Homepage doctors teaser — reads the SAME published Orchard doctors the
 * /doctors page, the admin panel and the booking form use (single source of
 * truth, audit §3).
 *
 * P1: in PRODUCTION a down/empty directory shows an availability notice —
 * fabricated static doctors are never displayed. The localized static copy
 * exists for DEVELOPMENT only.
 */
export async function DoctorsSection() {
  const t = await getTranslations("home.doctors");
  const td = await getTranslations("doctors");
  const locale = await getLocale();

  const { status, doctors } = await getClinicDoctors();
  const published = doctors.slice(0, 4);
  const isProduction = process.env.NODE_ENV === "production";
  const directoryDownOrEmpty = published.length === 0;

  const items = published.length
    ? published.map((doctor, i) => ({
        name: pickLocalized(doctor, "name", locale),
        specialty: pickLocalized(doctor, "specialty", locale),
        bio: pickLocalized(doctor, "bio", locale),
        image: doctor.photoUrl || doctorImages[i % doctorImages.length],
        href: `/doctors/${doctor.slug || doctor.contentItemId}`,
      }))
    : !isProduction
      ? ((t.raw("items") ?? []) as { name: string; specialty: string; bio: string }[])
          .map((doctor, i) => ({ ...doctor, image: doctorImages[i], href: "/doctors" }))
      : [];

  return (
    <section id="doctors" className="scroll-mt-24 py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <SectionHeading
            // Phase 20 §2: «تیم متخصصان» eyebrow badge removed
            title={t("title")}
            subtitle={t("subtitle")}
          />
        </Reveal>

        <div className="grid gap-6 sm:grid-cols-2 lg:gap-8">
          {items.map(
            (
              doctor: { name: string; specialty: string; bio: string; image: string; href: string },
              i: number
            ) => (
              <Reveal key={doctor.name} delay={(i % 4) * 120}>
                {/* Owner round §2B — the card IS the link to the doctor's
                    detail page (logical END portrait layout there). */}
                <Link
                  href={doctor.href}
                  className="group block h-full"
                  aria-label={doctor.name}
                >
                <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold">
                  {/* Photo */}
                  <div className="relative aspect-[3/4] overflow-hidden">
                    <Image
                      src={doctor.image}
                      alt={doctor.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover transition-transform duration-300 ease-smooth group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-linear-to-t from-primary-dark/95 via-primary-dark/20 to-transparent"
                    />
                    {/* Specialty chip */}
                    <span className="absolute start-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-black/40 px-3 py-1 text-[11px] font-semibold text-gold backdrop-blur-sm">
                      <Stethoscope className="size-3.5" aria-hidden="true" />
                      {doctor.specialty}
                    </span>
                  </div>
                  {/* Info */}
                  <div className="relative -mt-9 flex flex-1 flex-col gap-1.5 px-5 pb-5">
                    <h3 className="text-lg font-extrabold text-white drop-shadow-sm">
                      {doctor.name}
                    </h3>
                    <p className="text-sm font-semibold text-gold">
                      {doctor.specialty}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {doctor.bio}
                    </p>
                  </div>
                </article>
                </Link>
              </Reveal>
            )
          )}
        </div>

        {directoryDownOrEmpty && items.length === 0 ? (
          <p
            role="status"
            className="mt-8 rounded-card border border-dashed border-border/70 bg-card/50 p-6 text-center text-sm leading-relaxed text-muted-foreground"
          >
            {td("unavailable")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
