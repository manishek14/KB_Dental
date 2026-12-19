"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Menu as GlassMenu } from "glisse";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, routing } from "@/i18n/routing";

/**
 * Locale switcher — same Glisse Menu as the patient-panel toolbar, so the
 * open/close spring matches that control instead of a separate Radix menu.
 */
export function LocaleSwitcher() {
  const t = useTranslations("localeSwitcher");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <GlassMenu
      aria-label={t("label")}
      /* §2/§6 menu vs phone collision: the glisse card is absolutely
         anchored to the trigger's edge inside the header pill. With the
         default "end" the 200px card grows toward the header phone
         (0915…) — RTL toward the right, LTR toward the left. "start"
         anchors the opposite edge, so the open card always grows toward
         the header's far end (theme + panel/book + page edge) and never
         covers the phone link or the brand, at every width (desktop and
         ~386px mobile). */
      align="start"
      icon={<Languages className="size-5" aria-hidden="true" />}
      items={routing.locales.map((item) => {
        const selected = item === locale;
        return {
          label: localeNames[item],
          icon: selected ? (
            <Check className="size-4 text-gold" aria-hidden="true" />
          ) : undefined,
          onSelect: () => {
            if (!selected) router.replace(pathname, { locale: item });
          },
        };
      })}
    />
  );
}
