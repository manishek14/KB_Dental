"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";
import { MoveHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Draggable before/after image comparison slider.
 * The handle can be moved with pointer, touch and keyboard.
 *
 * Owner round 7 §10 — exported so the auto-rotating gallery showcase
 * (gallery-showcase.tsx) reuses the exact same compare interaction for its
 * still slides.
 */
export function CompareSlider({
  beforeSrc,
  afterSrc,
  alt,
  beforeLabel,
  afterLabel,
  hint,
}: {
  beforeSrc: string;
  afterSrc: string;
  alt: string;
  beforeLabel: string;
  afterLabel: string;
  hint: string;
}) {
  const [position, setPosition] = useState(50);
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const updateFromClientX = useCallback((clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, raw)));
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* synthetic events may not support pointer capture */
    }
    setDragging(true);
    updateFromClientX(event.clientX);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(event.clientX);
  };

  const stopDragging = () => setDragging(false);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      setPosition((p) => Math.max(0, p - 5));
      event.preventDefault();
    } else if (event.key === "ArrowRight") {
      setPosition((p) => Math.min(100, p + 5));
      event.preventDefault();
    }
  };

  return (
    <div
      ref={trackRef}
      dir="ltr"
      role="slider"
      aria-label={hint}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position)}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      className={cn(
        "group relative aspect-square w-full cursor-ew-resize touch-none select-none overflow-hidden rounded-card shadow-card ring-1 ring-border/70 transition-shadow duration-300 ease-smooth focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold",
        dragging && "cursor-grabbing"
      )}
    >
      {/* Before (full) */}
      <Image
        src={beforeSrc}
        alt={`${alt} – ${beforeLabel}`}
        fill
        sizes="(max-width: 1024px) 100vw, 50vw"
        className="object-cover"
        draggable={false}
      />
      {/* After (clipped) */}
      <div
        className="absolute inset-0"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <Image
          src={afterSrc}
          alt={`${alt} – ${afterLabel}`}
          fill
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover"
          draggable={false}
        />
      </div>

      {/* Labels */}
      <span className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="absolute right-3 top-3 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-gold-contrast">
        {afterLabel}
      </span>

      {/* Handle */}
      <div
        className="absolute inset-y-0 z-10 w-0.5 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.5)]"
        style={{ left: `${position}%` }}
      >
        <span
          className={cn(
            "absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-gold text-gold-contrast shadow-card transition-transform duration-300 ease-smooth",
            dragging ? "scale-110" : "group-hover:scale-105"
          )}
        >
          <MoveHorizontal className="size-5" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

export function BeforeAfterSection() {
  const t = useTranslations("home.portfolio");
  const items = t.raw("items") as { title: string; description: string }[];

  const cases = [
    {
      before: "/images/case-before-1.png",
      after: "/images/case-after-1.png",
      alt: items[0]?.title ?? "",
      item: items[0],
    },
    {
      before: "/images/case-before-2.png",
      after: "/images/case-after-2.png",
      alt: items[1]?.title ?? "",
      item: items[1],
    },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      {cases.map((caseItem, i) =>
        caseItem.item ? (
          <div
            key={caseItem.item.title}
            className="flex flex-col gap-4"
            data-animate-delay={i * 150}
          >
            <CompareSlider
              beforeSrc={caseItem.before}
              afterSrc={caseItem.after}
              alt={caseItem.alt}
              beforeLabel={t("before")}
              afterLabel={t("after")}
              hint={t("dragHint")}
            />
            <div className="flex flex-col gap-1 px-1">
              <h3 className="text-lg font-extrabold">{caseItem.item.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {caseItem.item.description}
              </p>
            </div>
          </div>
        ) : null
      )}
    </div>
  );
}
