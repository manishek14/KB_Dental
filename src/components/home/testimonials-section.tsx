"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Quote, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { EmblaCarouselType } from "embla-carousel";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { Button } from "@/components/ui/button";

type Testimonial = { name: string; role: string; text: string };

function TestimonialCard({ item }: { item: Testimonial }) {
  return (
    <figure className="flex h-full flex-col gap-4 rounded-card border border-border/70 bg-card p-6 shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/40 hover:shadow-gold sm:p-7">
      <div className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-full bg-gold/10 ring-1 ring-gold/30">
          <Quote className="size-5 text-gold" aria-hidden="true" />
        </span>
        <span className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className="size-4 fill-gold text-gold" />
          ))}
        </span>
      </div>
      <blockquote className="flex-1 text-sm leading-relaxed text-foreground/90 sm:text-[0.95rem]">
        {item.text}
      </blockquote>
      <figcaption className="flex items-center gap-3 border-t border-border/60 pt-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-linear-to-br from-primary-light to-primary-dark text-base font-extrabold text-gold ring-1 ring-gold/30">
          {item.name.trim().charAt(0)}
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-bold">{item.name}</span>
          <span className="text-xs text-gold">{item.role}</span>
        </span>
      </figcaption>
    </figure>
  );
}

export function TestimonialsSlider({ items }: { items: Testimonial[] }) {
  const t = useTranslations("home.testimonials");
  const locale = useLocale();
  const dir = getDirection(locale);

  const [api, setApi] = useState<EmblaCarouselType>();
  const [selected, setSelected] = useState(0);

  const onSelect = useCallback((emblaApi: EmblaCarouselType) => {
    setSelected(emblaApi.selectedScrollSnap());
  }, []);

  useEffect(() => {
    if (!api) return;
    api.on("select", onSelect);
    api.on("reInit", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api, onSelect]);

  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <Carousel
        setApi={setApi}
        opts={{ loop: true, align: "start", direction: dir }}
        className="px-4 sm:px-6"
      >
        <CarouselContent className="-mx-1">
          {items.map((item, i) => (
            <CarouselItem
              key={i}
              className="basis-full pl-1 sm:basis-1/2 lg:basis-1/3"
            >
              <div className="h-full pb-2 pt-2">
                <TestimonialCard item={item} />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4">
        <Button
          variant="outline"
          size="icon"
          aria-label={t("eyebrow")}
          onClick={() => api?.scrollPrev()}
          className="size-11 rounded-full border-border/70 transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast"
        >
          <PrevIcon className="size-5" aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-2">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => api?.scrollTo(i)}
              aria-label={`${i + 1}`}
              aria-current={i === selected}
              className={cn(
                "h-2 rounded-full transition-[width] duration-300 ease-smooth",
                i === selected
                  ? "w-8 bg-gold"
                  : "w-2 bg-border hover:bg-gold/50"
              )}
            />
          ))}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={t("eyebrow")}
          onClick={() => api?.scrollNext()}
          className="size-11 rounded-full border-border/70 transition-[border-color,background-color,color] duration-300 ease-smooth hover:border-gold hover:bg-gold hover:text-gold-contrast"
        >
          <NextIcon className="size-5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
