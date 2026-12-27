import Image from "next/image";
import { BadgeCheck, Instagram, Mail, MapPin, Phone, ArrowLeft, ArrowRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { localeAlternates } from "@/lib/utils/site-url";
import { Link } from "@/i18n/navigation";
import { getClinicDoctors } from "@/lib/clinic-directory";
import { pickLocalized } from "@/lib/utils/localize";
import { getDirection } from "@/i18n/routing";
import { clinicContact } from "@/lib/utils/constants";
import { CtaBand } from "@/components/pages/cta-band";
import { DoctorBookCta } from "@/components/pages/doctor-book-cta";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

/**
 * Owner round §2B — public doctor DETAIL page (/fa/doctors/[slug] · /en/… ·
 * /ar/…). Layout with LOGICAL properties only: the portrait sits at the
 * logical END of the flex row — visually LEFT in fa/ar (RTL) and visually
 * RIGHT in en (LTR) — exactly the owner's spec, one rule for every locale.
 * The vertical portrait floats with a very soft continuous up-down motion
 * (disabled under prefers-reduced-motion). Instagram + IRIMC authenticity
 * chips link to the owner-verified pages; no credentials are invented — the
 * bio copy is composed from the seeded title + clinic context.
 */

interface DoctorDetailProps {
  params: Promise<{ locale: string; slug: string }>;
}

async function findDoctor(slug: string) {
  const { doctors } = await getClinicDoctors();
  const decoded = decodeURIComponent(slug).toLowerCase();
  return (
    doctors.find(
      (doctor) =>
        doctor.slug?.toLowerCase() === decoded ||
        doctor.contentItemId.toLowerCase() === decoded
    ) ?? null
  );
}

export async function generateMetadata({
  params,
}: DoctorDetailProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const doctor = await findDoctor(slug);
  if (!doctor) return {};
  const name = pickLocalized(doctor, "name", locale);
  return {
    title: name,
    description: pickLocalized(doctor, "bio", locale).slice(0, 155),
    alternates: localeAlternates(locale, `/doctors/${slug}`),
  };
}

export default async function DoctorDetailPage({ params }: DoctorDetailProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "doctors" });
  const tp = await getTranslations({ locale, namespace: "pages.doctors" });
  const dir = getDirection(locale);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  const doctor = await findDoctor(slug);
  if (!doctor) notFound();

  const name = pickLocalized(doctor, "name", locale);
  const specialty = pickLocalized(doctor, "specialty", locale);
  const bio = pickLocalized(doctor, "bio", locale);
  const portrait = doctor.photoUrl || "/media/doctors/dr-banafsheh-yaloodbardan.png";

  return (
    <>
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Link
            href="/doctors"
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-gold"
          >
            <BackIcon className="size-4" aria-hidden="true" />
            {t("backToDoctors")}
          </Link>

          <div className="mt-6 flex flex-col items-center gap-8 rounded-card border border-border/70 bg-card/60 p-6 shadow-card backdrop-blur-md sm:mt-8 sm:gap-10 sm:p-10 lg:flex-row lg:items-stretch">
            {/* Portrait — logical END of the row (visual left in RTL, right in LTR) */}
            <div className="relative order-last flex w-full max-w-sm shrink-0 items-end justify-center lg:w-[38%]">
              <div className="doctor-portrait-float relative aspect-[3/4] w-full overflow-hidden rounded-card border border-gold/25 shadow-[var(--glass-shadow)]">
                <Image
                  src={portrait}
                  alt={name}
                  fill
                  sizes="(max-width: 1024px) 90vw, 38vw"
                  className="object-cover object-top"
                  priority
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-primary-dark/80 to-transparent"
                />
              </div>
            </div>

            {/* Text column — flows at the logical START */}
            <div className="flex min-w-0 flex-1 flex-col gap-5">
              <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-black text-white sm:text-3xl">
                  {name}
                </h1>
                <p className="text-base font-bold text-gold sm:text-lg">
                  {specialty}
                </p>
                {typeof doctor.experienceYears === "number" &&
                doctor.experienceYears > 0 ? (
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-gold/15 text-xs font-black text-gold">
                      {doctor.experienceYears}
                    </span>
                    {t("experienceYears")}
                  </p>
                ) : null}
              </div>

              {bio ? (
                <p className="max-w-prose text-sm leading-relaxed text-foreground/85 sm:text-[15px]">
                  {bio}
                </p>
              ) : null}

              {doctor.irimcAddress ? (
                <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                  <span>
                    <span className="font-semibold text-foreground/80">
                      {t("clinicAddress")}:{" "}
                    </span>
                    {doctor.irimcAddress}
                  </span>
                </p>
              ) : null}

              {doctor.phone ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="size-4 shrink-0 text-gold" aria-hidden="true" />
                  <span className="font-semibold text-foreground/80">
                    {t("phoneLabel")}:
                  </span>
                  <a
                    href={`tel:${doctor.phone}`}
                    dir="ltr"
                    className="font-bold text-gold transition-colors hover:text-gold-soft"
                  >
                    {doctor.phone}
                  </a>
                </p>
              ) : null}

              {/* Owner round §15 — doctor contact e-mail (owner-supplied,
                  per-slug map): mailto link + readable text, same row anatomy
                  as the phone above. Doctors without an entry render no row —
                  no e-mail is ever invented. */}
              {(() => {
                const email = doctor.slug
                  ? clinicContact.doctorEmails[doctor.slug]
                  : undefined;
                if (!email) return null;
                return (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Mail className="size-4 shrink-0 text-gold" aria-hidden="true" />
                    <span className="font-semibold text-foreground/80">
                      {t("emailLabel")}:
                    </span>
                    <a
                      href={`mailto:${email}`}
                      dir="ltr"
                      className="font-bold text-gold transition-colors hover:text-gold-soft"
                    >
                      {email}
                    </a>
                  </p>
                );
              })()}

              {/* Instagram + IRIMC authenticity chips */}
              <div className="flex flex-wrap gap-3">
                {doctor.instagramUrl ? (
                  <Button
                    asChild
                    variant="outline"
                    className="border-gold/40 font-bold text-gold hover:bg-gold hover:text-gold-contrast"
                  >
                    <a
                      href={doctor.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Instagram className="me-2 size-4" aria-hidden="true" />
                      {t("instagram")}
                    </a>
                  </Button>
                ) : null}
                {doctor.irimcUrl ? (
                  <Button
                    asChild
                    variant="outline"
                    className="border-border/70 font-bold text-foreground/85 hover:border-gold/50 hover:bg-gold/10 hover:text-gold"
                  >
                    <a
                      href={doctor.irimcUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <BadgeCheck className="me-2 size-4 text-gold" aria-hidden="true" />
                      {t("authenticity")}
                    </a>
                  </Button>
                ) : null}
              </div>

              <DoctorBookCta
                doctorUserId={doctor.doctorUserId}
                label={tp("book")}
              />

              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("detailNote")}
              </p>
            </div>
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
