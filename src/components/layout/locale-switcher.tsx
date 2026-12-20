"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Menu as GlassMenu } from "glisse";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, routing } from "@/i18n/routing";

/**
 * Locale switcher — the glisse GlassMenu (Liquid Glass card + menu spring),
 * NOT a Radix dropdown card: the owner requires the glassyui.com look on
 * every surface, so the visible card is always glisse glass.
 *
 * Collision safety is restored WITHOUT Radix, by giving each host context
 * the right anchor. Glisse's `align` is direction-aware (glisse source:
 * held = end when align="start" is read in RTL, mirrored in LTR), i.e. the
 * card always grows toward the logical END edge of its trigger:
 *
 *  - Public header (align="start"): the phone link precedes the utility
 *    cluster in DOM, so it sits on the trigger's inline-START side in BOTH
 *    directions; growing toward inline-END moves the 200px card AWAY from
 *    the phone/brand in RTL and LTR alike, and it stays inside the viewport
 *    at desktop and ~386px (the ≤440px `header-utility-cluster` width clamp
 *    in globals.css keeps the narrow phone fit).
 *
 *  - Panel toolbar / admin topbar (align="end"): here the switcher sits at
 *    the toolbar's inline-END (⋮ menu / view-site beyond it, near the
 *    viewport edge), so growing toward inline-END would clip off-screen.
 *    align="end" flips the growth toward inline-START (into the toolbar's
 *    roomy middle) — fully on-screen at every width, never over the edge.
 */
export function LocaleSwitcher({
  align = "start",
}: {
  align?: "start" | "end";
}) {
  const t = useTranslations("localeSwitcher");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <GlassMenu
      aria-label={t("label")}
      align={align}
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
