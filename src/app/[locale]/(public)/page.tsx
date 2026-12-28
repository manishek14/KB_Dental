import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HeroSlider, type HeroSlide } from "@/components/home/hero-slider";
import { ServicesSection } from "@/components/home/services-section";
import { AboutSection } from "@/components/home/about-section";
import { DoctorsSection } from "@/components/home/doctors-section";
import { GalleryShowcase } from "@/components/home/gallery-showcase";
import { TestimonialsSlider } from "@/components/home/testimonials-section";
import { NewsSection } from "@/components/home/news-section";
import { FinalCtaSection } from "@/components/home/final-cta-section";
import { AppointmentAnchorController } from "@/components/home/appointment-anchor-controller";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { db, dbReadSafe } from "@/lib/db";
import { contentGallery, heroSlide, patientReview } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { pickLocalized } from "@/lib/utils/localize";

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

/**
 * Owner round 7 §10 — home portfolio section now feeds the AUTO-ROTATING
 * gallery showcase from the SAME content store the /gallery page reads
 * (admin §7 samples: before/after pairs + video mode). Fail-soft: an empty
 * or degraded store falls back to the showcase's static cases.
 */
async function PortfolioSection({ locale }: { locale: string }) {
  const rows = await dbReadSafe(
    () =>
      db
        .select()
        .from(contentGallery)
        .where(eq(contentGallery.published, true))
        .orderBy(asc(contentGallery.order)),
    []
  );
  const items = rows.map((row) => ({
    id: row.id,
    title: pickLocalized(row, "title", locale),
    description: pickLocalized(row, "desc", locale),
    before: row.beforeImage || undefined,
    after: row.afterImage || row.image || undefined,
    videoUrl: row.isVideo && row.videoUrl ? row.videoUrl : undefined,
  }));
  return <GalleryShowcase items={items} />;
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "home" });

  // Owner round §8 — Hero Slider CMS: published store slides (sort asc) win;
  // an empty or degraded store falls back to the i18n copy + static images so
  // the home page is NEVER blank. textVisible=OFF hides the overlay copy
  // without an empty box; ctaVisible=OFF removes the hero CTAs (the header
  // Book chip keeps «رزرو نوبت» reachable from every page).
  const heroSlidesRaw = t.raw("hero.slides") as HeroSlide[];
  const heroAlts = t.raw("hero.slideAlts") as string[];
  const storedSlides = await dbReadSafe(
    () =>
      db
        .select()
        .from(heroSlide)
        .where(eq(heroSlide.published, true))
        .orderBy(asc(heroSlide.sort)),
    [],
  );
  const heroSlides: HeroSlide[] = storedSlides.length
    ? storedSlides.map((row) => ({
        eyebrow: "",
        titleStart: pickLocalized(row, "titleStart", locale),
        titleHighlight: pickLocalized(row, "titleHighlight", locale),
        subtitle: pickLocalized(row, "subtitle", locale),
        image: row.image,
        imageAlt: row.imageAlt,
        ctaVisible: row.ctaVisible,
      }))
    : heroSlidesRaw.map((slide) => ({ ...slide, ctaVisible: true }));
  const heroTextVisible = storedSlides.length
    ? storedSlides.map((row) => row.textVisible)
    : heroSlidesRaw.map(() => true);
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
      db
        .select({ patientName: patientReview.patientName, comment: patientReview.comment })
        .from(patientReview)
        .where(eq(patientReview.status, "published"))
        .orderBy(desc(patientReview.createdAt))
        .limit(6),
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
      <HeroSlider
        slides={heroSlides}
        slideAlts={heroAlts}
        textVisibility={heroTextVisible}
      />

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
            <Suspense fallback={<SectionFallback />}>
              <PortfolioSection locale={locale} />
            </Suspense>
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

      {/* Hotfix §8 — completes cross-route «رزرو نوبت» hops: smooth-scrolls
          to #appointment and relays the doctor preset from the doctor
          detail CTA (no visible output). */}
      <AppointmentAnchorController />
    </>
  );
}
