"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import useEmblaCarousel from "embla-carousel-react";
import type { EmblaOptionsType } from "embla-carousel";
import { getDirection } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useLocale } from "next-intl";

/**
 * Owner round §6 — ordered news gallery slider on the public detail page.
 * Cover image already leads the hero; this renders the REMAINING ordered
 * images in an RTL-aware glass-framed carousel (Banafsheh glass tokens,
 * gold arrows, iOS-like spring dots). Renders nothing when there is no
 * gallery beyond the cover.
 */
export function NewsGallerySlider({
  images,
  title,
}: {
  images: string[];
  title: string;
}) {
  const locale = useLocale();
  const dir = getDirection(locale);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const opts: EmblaOptionsType = { direction: dir === "rtl" ? "rtl" : "ltr", loop: true, align: "start" };
  const [emblaRef, emblaApi] = useEmblaCarousel(opts);
  const [selected, setSelected] = useState(0);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelected(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on("select", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi, onSelect]);

  const onPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const onNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);

  if (images.length === 0) return null;

  return (
    <div
      className="relative overflow-hidden rounded-card border border-border/60 bg-card/60 shadow-card backdrop-blur-md"
      aria-label={title}
    >
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {images.map((src, i) => (
            <div key={`${src}-${i}`} className="relative min-w-0 flex-[0_0_100%]">
              <div className="relative aspect-[16/9]">
                <Image
                  src={src}
                  alt={`${title} — ${i + 1}`}
                  fill
                  sizes="(max-width: 768px) 100vw, 48rem"
                  className="object-cover"
                  priority={i === 0}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Arrows — header-chip glass language (owner §7 consistency) */}
      <button
        type="button"
        onClick={onPrev}
        aria-label="previous"
        className="header-chip absolute start-3 top-1/2 z-10 -translate-y-1/2"
      >
        <BackIcon className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label="next"
        className="header-chip absolute end-3 top-1/2 z-10 -translate-y-1/2"
      >
        <ForwardIcon className="size-4" aria-hidden="true" />
      </button>

      {/* Dots */}
      {images.length > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
          {images.map((_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={cn(
                "size-1.5 rounded-full bg-white/40 transition-[background-color,transform] duration-200",
                i === selected && "scale-125 bg-gold"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
