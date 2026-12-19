"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const emptySubscribe = () => () => {};

export function ThemeToggle() {
  const t = useTranslations("theme");
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("toggle")}
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      /* §3/§5 hover overflow: the ghost button ships rounded-md; inside the
         header's rounded-full glass pill its square hover/focus background
         pokes past the pill's curved end caps (visible artifact). size-10
         matches the glisse locale trigger (40px) and rounded-full keeps the
         hover/focus surface concentric with the pill — no spill, centered
         icon, comfortable 44px pill touch target on desktop AND mobile. */
      className="size-10 rounded-full"
    >
      {mounted && theme === "light" ? (
        <Sun className="size-5" aria-hidden="true" />
      ) : (
        <Moon className="size-5" aria-hidden="true" />
      )}
    </Button>
  );
}
