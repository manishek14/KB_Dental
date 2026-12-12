"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, usePathname } from "@/i18n/navigation";
import { localeNames, routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * Locale switcher — iOS-like interaction (audit §2A):
 *   - trigger gives immediate tactile press feedback (spring scale),
 *   - the menu opens with a soft spring (opacity + scale + micro-shift),
 *     closes with a quick graceful fade,
 *   - the active locale is visually distinct (gold + check, aria-current),
 *   - rendering is portal-based so nothing jumps in the page layout,
 *   - keyboard (Enter/Space/Escape/arrows) and screen-reader semantics come
 *     from Radix; `prefers-reduced-motion` collapses the animation via the
 *     global reduced-motion rules,
 *   - language change is REAL: next-intl navigation rewrites the locale
 *     segment and re-renders server components in the new locale.
 */
export function LocaleSwitcher() {
  const t = useTranslations("localeSwitcher");
  const locale = useLocale();
  const pathname = usePathname();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("label")}
          className="transition-transform duration-150 ease-spring active:scale-90"
        >
          <Languages className="size-5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="min-w-44 data-[state=open]:animate-menu-spring-in data-[state=closed]:animate-menu-spring-out"
      >
        <div role="radiogroup" aria-label={t("label")}>
          {routing.locales.map((item) => {
            const selected = item === locale;
            return (
              <DropdownMenuItem key={item} asChild>
                <Link
                  href={pathname}
                  locale={item}
                  aria-current={selected ? "true" : undefined}
                  role="radio"
                  aria-checked={selected}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-input px-3 py-2.5 text-sm transition-[color,background-color,transform] duration-200 ease-spring active:scale-[0.97]",
                    selected
                      ? "bg-gold/10 font-bold text-gold"
                      : "font-medium text-foreground hover:bg-accent hover:text-gold"
                  )}
                >
                  {localeNames[item]}
                  {selected ? (
                    <Check className="size-4 shrink-0 text-gold" aria-hidden="true" />
                  ) : null}
                </Link>
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
