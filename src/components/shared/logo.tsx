import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Clinic wordmark. `tone="light"` renders the text in white/gold for
 * dark surfaces (e.g. the auth brand panel and the footer).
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
      <span className="flex size-10 items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary-dark shadow-soft ring-1 ring-gold/30">
        <Sparkles className="size-5 text-gold" aria-hidden="true" />
      </span>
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
    </span>
  );
}
