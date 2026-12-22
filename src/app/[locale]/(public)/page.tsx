import { Suspense } from "react";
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
import { db, dbReadSafe } from "@/lib/db";

/**
 * Streaming placeholder for the async home sections. The section shells are
 * wrapped in <Suspense> so GET "/" answers with the page shell immediately
 * instead of blocking on upstream data (Orchard fetches are bounded by
 * orchardFetch's timeout, but the ZCode Sites warmup window is still best
 * spent on the shell — sections stream in as their data resolves).
 */
function SectionFallback() {
  return (
    <div
      aria-hidden="true"
      aria-busy="true"
      className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6"
    >
      <div className="h-8 w-48 animate-pulse rounded-full bg-muted" />
      <div className="mt-8 grid gap-6 sm:grid-cols-3">
        <div className="h-44 animate-pulse rounded-2xl bg-muted" />
        <div className="h-44 animate-pulse rounded-2xl bg-muted" />
        <div className="h-44 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}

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
  const i18nTestimonials = t.raw("testimonials.items") as {
    name: string;
    role: string;
    text: string;
  }[];

  // Owner §4 — moderation-safe display: the slider reads ONLY status
  // "published" reviews (every submission lands "pending" until the clinic
  // approves it). Published rows are APPENDED after the i18n items so the
  // seeded testimonials stay first. Fail-soft (§4): a missing table or a
  // degraded SQLite must never break the home page — i18n items render alone.
  const publishedReviews = await dbReadSafe(
    () =>
      db.patientReview.findMany({
        where: { status: "published" },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { patientName: true, comment: true },
      }),
    []
  );
  const verifiedPatientRole = t("testimonials.verifiedPatient");
  const testimonialItems = [
    ...i18nTestimonials,
    ...publishedReviews.map((review) => ({
      name: review.patientName,
      role: verifiedPatientRole,
      text: review.comment,
    })),
  ];

  return (
    <>
      {/* 1 — Full-width luxury hero slider */}
      <HeroSlider slides={heroSlides} slideAlts={heroAlts} />

      {/* 2 — Services (streams; shell answers the warmup probe instantly) */}
      <Suspense fallback={<SectionFallback />}>
        <ServicesSection />
      </Suspense>

      {/* 3 — About / Why us + animated statistics (streams) */}
      <Suspense fallback={<SectionFallback />}>
        <AboutSection />
      </Suspense>

      {/* 4 — Doctors (streams) */}
      <Suspense fallback={<SectionFallback />}>
        <DoctorsSection />
      </Suspense>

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

      {/* 7 — News & Events (streams) */}
      <Suspense fallback={<SectionFallback />}>
        <NewsSection />
      </Suspense>

      {/* 8 — Final CTA + appointment form */}
      <FinalCtaSection />
    </>
  );
}
