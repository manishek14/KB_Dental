import Image from "next/image";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import {
  LOGO_ALT,
  LOGO_MARK_SRC,
  LOGO_SHOW_WORDMARK_TEXT,
} from "@/lib/brand";

/**
 * Clinic brand mark + wordmark — rendered by EVERY logo surface (public
 * header, mobile drawer, admin shell, patient panel sidebar, footer, auth
 * brand panel). `tone="light"` renders the text in white/gold for dark
 * surfaces.
 *
 * Owner §8: the mark comes from /public per src/lib/brand.ts. While the
 * final asset is pending, the shipped gradient tile (Sparkles) stays; once
 * LOGO_MARK_SRC is set, the real asset renders here automatically with the
 * Persian alt text «کلینیک دندانپزشکی بنفشه».
 */
export function Logo({
  className,
  tone = "default",
}: {
  className?: string;
  tone?: "default" | "light";
}) {
  const t = useTranslations("common");
  const light = tone === "light";

  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      {LOGO_MARK_SRC ? (
        <span className="relative flex size-10 shrink-0 items-center justify-center">
          <Image
            src={LOGO_MARK_SRC}
            alt={LOGO_ALT}
            width={40}
            height={40}
            className="size-10 object-contain"
            priority
          />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary-dark shadow-soft ring-1 ring-gold/30"
        >
          <Sparkles className="size-5 text-gold" aria-hidden="true" />
        </span>
      )}
      {LOGO_SHOW_WORDMARK_TEXT && (
        <span className="flex flex-col leading-tight">
          <span
            className={cn(
              "text-base font-extrabold",
              light ? "text-white" : undefined
            )}
          >
            {t("appName")}
          </span>
          <span className="text-[11px] font-medium text-gold">
            {t("brandSuffix")}
          </span>
        </span>
      )}
    </span>
  );
}
