"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * Locale switcher.
 *
 * Fix 6 — viewport collision: the previous glisse GlassMenu anchored its
 * 200px card with a PHYSICAL left/right edge to the trigger (`.lg-menu-card
 * { right: 0 }` / `[data-held=start] { left: 0 }`) and only flips VERTICALLY.
 * In an RTL header the trigger sits at the header's physical end, so one
 * anchor grows the card OFF the viewport edge and the other lays it over the
 * phone/brand — exactly the owner screenshots. Radix DropdownMenu has real
 * collision detection (side + align flipping AND shifting with
 * collisionPadding), so the card can never leave the viewport or cover the
 * adjacent phone link / panel CTA — on the public header AND the admin
 * chrome, which share this component. The card keeps the project's glass
 * picker skin and menu-spring motion.
 */
export function LocaleSwitcher() {
  const t = useTranslations("localeSwitcher");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("label")}
        className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-200 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <Languages className="size-5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={10}
        /* Stay inside the viewport with a 12px breathing margin; never
           overlap the phone number or neighbouring header controls. */
        collisionPadding={12}
        className="min-w-44 rounded-card border-border/70 bg-popover/95 shadow-card backdrop-blur-md data-[state=open]:animate-menu-spring-in data-[state=closed]:animate-menu-spring-out"
      >
        {routing.locales.map((item) => {
          const selected = item === locale;
          return (
            <DropdownMenuItem
              key={item}
              aria-current={selected ? "true" : undefined}
              onSelect={() => {
                if (!selected) router.replace(pathname, { locale: item });
              }}
              className={cn(
                "rounded-xl px-3 py-2.5 text-sm",
                selected && "bg-gold/10 font-bold text-gold"
              )}
            >
              {selected ? (
                <Check className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <span className="size-4 shrink-0" aria-hidden="true" />
              )}
              {localeNames[item]}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
