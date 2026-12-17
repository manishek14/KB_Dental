import {
  Clock,
  Instagram,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Send,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localeAlternates } from "@/lib/utils/site-url";
import { CtaBand } from "@/components/pages/cta-band";
import { PageHero } from "@/components/pages/page-hero";
import { ContactForm } from "@/components/pages/contact-form";
import { Reveal } from "@/components/home/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import { clinicContact } from "@/lib/utils/constants";

const mapsUrl =
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent(clinicContact.mapsQuery);


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.contact" });
  return {
    title: t("title"),
    description: t("subtitle"),
    // Per-page canonical + hreflang (never inherit the bare-root one).
    alternates: localeAlternates(locale, "/contact"),
  };
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "pages.contact" });
  const tc = await getTranslations({ locale, namespace: "contact" });
  const tf = await getTranslations({ locale, namespace: "footer" });

  const faqItems = t.raw("faq.items") as { q: string; a: string }[];

  return (
    <>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      {/* Info + form */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-5">
          {/* Contact info column */}
          <Reveal className="reveal-start lg:col-span-2">
            <div className="flex flex-col gap-5">
              <h2 className="text-2xl font-black">{tc("title")}</h2>

              <a
                href={`tel:${clinicContact.phoneE164}`}
                className="group flex items-center gap-4 rounded-card border border-border/70 bg-card p-5 transition-[transform,border-color,box-shadow] duration-200 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30">
                  <Phone
                    strokeWidth={1.5}
                    className="size-6 text-gold"
                    aria-hidden="true"
                  />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    {tc("phone")}
                  </span>
                  <span
                    dir="ltr"
                    className="font-bold transition-colors duration-300 group-hover:text-gold"
                  >
                    {tc("phoneValue")}
                  </span>
                </span>
              </a>

              <a
                href={`mailto:${clinicContact.email}`}
                className="group flex items-center gap-4 rounded-card border border-border/70 bg-card p-5 transition-[transform,border-color,box-shadow] duration-200 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30">
                  <Mail
                    strokeWidth={1.5}
                    className="size-6 text-gold"
                    aria-hidden="true"
                  />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Email</span>
                  <span
                    dir="ltr"
                    className="text-sm font-bold transition-colors duration-200 group-hover:text-gold"
                  >
                    {tc("emailValue")}
                  </span>
                </span>
              </a>

              <div className="flex items-start gap-4 rounded-card border border-border/70 bg-card p-5">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30">
                  <MapPin
                    strokeWidth={1.5}
                    className="size-6 text-gold"
                    aria-hidden="true"
                  />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    {tc("address")}
                  </span>
                  <span className="text-sm font-bold leading-relaxed">
                    {tc("addressValue")}
                  </span>
                </span>
              </div>

              <div className="flex items-start gap-4 rounded-card border border-border/70 bg-card p-5">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30">
                  <Clock
                    strokeWidth={1.5}
                    className="size-6 text-gold"
                    aria-hidden="true"
                  />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    {tc("hours")}
                  </span>
                  <span className="text-sm font-bold">{tc("hoursValue")}</span>
                </span>
              </div>

              {/* Socials */}
              <div className="flex items-center gap-2">
                <span className="me-1 text-sm text-muted-foreground">
                  {tf("followUs")}:
                </span>
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram"
                  className="flex size-10 items-center justify-center rounded-input border border-border bg-card text-muted-foreground transition-[transform,border-color,color] duration-300 ease-smooth hover:-translate-y-0.5 hover:border-gold/50 hover:text-gold"
                >
                  <Instagram className="size-4" aria-hidden="true" />
                </a>
                <a
                  href="https://telegram.org"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Telegram"
                  className="flex size-10 items-center justify-center rounded-input border border-border bg-card text-muted-foreground transition-[transform,border-color,color] duration-300 ease-smooth hover:-translate-y-0.5 hover:border-gold/50 hover:text-gold"
                >
                  <Send className="size-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </Reveal>

          {/* Form column */}
          <Reveal className="lg:col-span-3" delay={120}>
            <ContactForm />
          </Reveal>
        </div>
      </section>

      {/* Map band */}
      <section className="pb-20 sm:pb-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal>
            <Card className="overflow-hidden border-gold/25">
              <CardContent className="relative flex flex-col items-start justify-between gap-6 bg-linear-to-br from-primary via-primary to-primary-dark p-8 sm:flex-row sm:items-center sm:p-10">
                <div
                  aria-hidden="true"
                  className="pattern-dots absolute inset-0 opacity-20"
                />
                <div className="relative flex items-center gap-5">
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10">
                    <Navigation
                      strokeWidth={1.5}
                      className="size-7 text-gold"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="flex flex-col gap-1.5">
                    <h2 className="text-xl font-black text-white">
                      {t("map.title")}
                    </h2>
                    <p className="text-sm text-white/70">
                      {tc("addressValue")}
                    </p>
                  </div>
                </div>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  // Hooked into the shared mobile Glass system: anchor CTAs
                  // are buttons too (Phase 20 §6 — no interactive control
                  // may stay outside the glass contract).
                  data-mgb=""
                  data-variant="gold"
                  className="relative inline-flex items-center gap-2 rounded-input bg-gold px-6 py-3 text-sm font-bold text-gold-contrast shadow-gold transition-[transform,background-color,box-shadow] duration-300 ease-smooth hover:-translate-y-0.5 hover:bg-gold-soft hover:shadow-gold-lg"
                >
                  <MapPin className="size-4" aria-hidden="true" />
                  {t("map.button")}
                </a>
              </CardContent>
            </Card>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section className="pb-20 sm:pb-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <Reveal>
            <SectionHeading
              eyebrow={t("faq.eyebrow")}
              title={t("faq.title")}
            />
          </Reveal>
          <Reveal delay={120}>
            <Accordion type="single" collapsible className="w-full">
              {faqItems.map((item, i) => (
                <AccordionItem key={i} value={`faq-${i}`}>
                  <AccordionTrigger className="text-start font-bold hover:text-gold hover:no-underline">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="leading-relaxed text-muted-foreground">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
