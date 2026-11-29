import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  const t = useTranslations("common");

  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="flex size-10 items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary-dark shadow-soft ring-1 ring-gold/30">
        <Sparkles className="size-5 text-gold" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-base font-extrabold">{t("appName")}</span>
        <span className="text-[11px] font-medium text-gold">{t("brandSuffix")}</span>
      </span>
    </span>
  );
}
