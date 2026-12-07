import { getTranslations, setRequestLocale } from "next-intl/server";
import { HeroSlider, type HeroSlide } from "@/components/home/hero-slider";
import { ServicesSection } from "@/components/home/services-section";
import { AboutSection } from "@/components/home/about-section";
import { DoctorsSection } from "@/components/home/doctors-section";
import { BeforeAfterSection } from "@/components/home/before-after-section";
import { TestimonialsSlider } from "@/components/home/testimonials-section";
import { NewsSection } from "@/components/home/news-section";
import { FinalCtaSection } from "@/components/home/final-cta-section";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "home" });

  const heroSlides = t.raw("hero.slides") as HeroSlide[];
  const heroAlts = t.raw("hero.slideAlts") as string[];
  const testimonialItems = t.raw("testimonials.items") as {
    name: string;
    role: string;
    text: string;
  }[];

  return (
    <>
      {/* 1 — Full-width luxury hero slider */}
      <HeroSlider slides={heroSlides} slideAlts={heroAlts} />

      {/* 2 — Services */}
      <ServicesSection />

      {/* 3 — About / Why us + animated statistics */}
      <AboutSection />

      {/* 4 — Doctors */}
      <DoctorsSection />

      {/* 5 — Portfolio / Before-After */}
      <section
        id="gallery"
        className="scroll-mt-24 bg-card/30 py-24 sm:py-32"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <SectionHeading
              // Phase 20 §2: «نمونه کارها» eyebrow badge removed
              title={t("portfolio.title")}
              subtitle={t("portfolio.subtitle")}
            />
          </Reveal>
          <Reveal delay={120}>
            <BeforeAfterSection />
          </Reveal>
        </div>
      </section>

      {/* 6 — Testimonials slider (badge removed per Phase 19 §11.1 —
          section spacing tightened to match the shorter heading block) */}
      <section
        id="testimonials"
        className="relative scroll-mt-24 overflow-hidden py-20 sm:py-28"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -start-32 bottom-0 size-96 rounded-full bg-gold/5 blur-3xl"
        />
        <div className="relative">
          <Reveal>
            <SectionHeading
              title={t("testimonials.title")}
              subtitle={t("testimonials.subtitle")}
            />
          </Reveal>
          <Reveal delay={120}>
            <TestimonialsSlider items={testimonialItems} />
          </Reveal>
        </div>
      </section>

      {/* 7 — News & Events */}
      <NewsSection />

      {/* 8 — Final CTA + appointment form */}
      <FinalCtaSection />
    </>
  );
}
