import Image from "next/image";
import { Instagram, Phone, Send, Stethoscope } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { clinicContact } from "@/lib/utils/constants";

const doctorImages = [
  "/images/doctor-1.png",
  "/images/doctor-2.png",
  "/images/doctor-3.png",
  "/images/doctor-4.png",
];

export async function DoctorsSection() {
  const t = await getTranslations("home.doctors");

  return (
    <section id="doctors" className="scroll-mt-24 py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <SectionHeading
            eyebrow={t("eyebrow")}
            title={t("title")}
            subtitle={t("subtitle")}
          />
        </Reveal>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {t.raw("items").map(
            (
              doctor: { name: string; specialty: string; bio: string },
              i: number
            ) => (
              <Reveal key={doctor.name} delay={(i % 4) * 120}>
                <article className="group relative overflow-hidden rounded-card border border-border/70 bg-card shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold">
                  {/* Photo */}
                  <div className="relative aspect-[3/4] overflow-hidden">
                    <Image
                      src={doctorImages[i]}
                      alt={doctor.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover transition-transform duration-500 ease-smooth group-hover:scale-105"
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
                    {/* Social row revealed on hover */}
                    <div className="absolute bottom-3 end-3 flex translate-y-3 items-center gap-2 opacity-0 transition-[transform,opacity] duration-300 ease-out group-hover:translate-y-0 group-hover:opacity-100">
                      <a
                        href={`tel:${clinicContact.phoneE164}`}
                        aria-label={doctor.name}
                        className="flex size-9 items-center justify-center rounded-full border border-gold/50 bg-black/40 text-gold backdrop-blur-sm transition-colors duration-200 hover:bg-gold hover:text-gold-contrast"
                      >
                        <Phone className="size-4" aria-hidden="true" />
                      </a>
                      <a
                        href="https://instagram.com"
                        target="_blank"
                        rel="noreferrer"
                        aria-label={doctor.name}
                        className="flex size-9 items-center justify-center rounded-full border border-gold/50 bg-black/40 text-gold backdrop-blur-sm transition-colors duration-300 hover:bg-gold hover:text-gold-contrast"
                      >
                        <Instagram className="size-4" aria-hidden="true" />
                      </a>
                      <a
                        href="https://telegram.org"
                        target="_blank"
                        rel="noreferrer"
                        aria-label={doctor.name}
                        className="flex size-9 items-center justify-center rounded-full border border-gold/50 bg-black/40 text-gold backdrop-blur-sm transition-colors duration-300 hover:bg-gold hover:text-gold-contrast"
                      >
                        <Send className="size-4" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  {/* Info */}
                  <div className="relative -mt-9 flex flex-col gap-1.5 px-5 pb-5">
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
              </Reveal>
            )
          )}
        </div>
      </div>
    </section>
  );
}
