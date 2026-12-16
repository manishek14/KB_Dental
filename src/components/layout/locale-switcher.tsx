"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { Menu as GlassMenu } from "glisse";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, routing } from "@/i18n/routing";

type GlassMenuItems = ComponentProps<typeof GlassMenu>["items"];

/**
 * Locale switcher — now the SAME Liquid-Glass menu as the patient panel
 * (audit §2B): glisse's Menu opens/closes with the identical spring+morph
 * animation (open ≈ 600ms/46 damping, close ≈ 121ms/15.4) the panel chrome
 * uses, so the trigger-to-card motion feels exactly the same everywhere.
 *
 *   - trigger: the Languages glyph in glisse's glass circle,
 *   - entries: the locale names; the ACTIVE locale is gold + check-marked,
 *   - glisse's menu items keep keyboard (arrows/Escape/type-ahead) and
 *     role="menuitem" semantics,
 *   - language change is REAL: next-intl navigation rewrites the locale
 *     segment and re-renders server components in the new locale
 *     (router.replace keeps the history stack clean),
 *   - `prefers-reduced-motion` collapses the animation via glisse's own
 *     reduced-motion rules.
 *
 * NOTE: glisse renders the menu card inline (no portal), so parents that
 * tint descendant buttons must exclude role="menuitem" — see header.tsx.
 */
export function LocaleSwitcher() {
  const t = useTranslations("localeSwitcher");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  const items: GlassMenuItems = routing.locales.map((item) => {
    const selected = item === locale;
    return {
      label: (
        <span
          className={selected ? "font-bold text-gold" : "font-medium"}
          aria-current={selected ? "true" : undefined}
        >
          {localeNames[item]}
        </span>
      ),
      icon: selected ? <Check className="text-gold" aria-hidden="true" /> : undefined,
      onSelect: () => {
        if (!selected) router.replace(pathname, { locale: item });
      },
    };
  });

  return (
    <GlassMenu aria-label={t("label")} icon={<Languages />} items={items} />
  );
}
