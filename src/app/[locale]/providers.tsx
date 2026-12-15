"use client";

import { useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { DevConsoleCapture } from "@/components/dev/console-capture";

/**
 * Smooth theme-switch animation (§7): next-themes flips [data-theme] on
 * <html> instantly. While the attribute changes we add a short-lived
 * `theme-transition` class so only color-bearing properties glide
 * (background-color, border-color, color, fill, stroke, box-shadow) — the
 * global reduced-motion collapse still wins for users who prefer reduced
 * motion. The class is removed after the animation window so Tailwind's
 * own hover/entrance transitions are never permanently overridden.
 */
function useThemeSwitchTransition() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof MutationObserver === "undefined"
    ) {
      return;
    }

    let cleanupTimer: number | undefined;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    if (prefersReducedMotion.matches) return;

    const observer = new MutationObserver(() => {
      document.documentElement.classList.add("theme-transition");
      window.clearTimeout(cleanupTimer);
      cleanupTimer = window.setTimeout(() => {
        document.documentElement.classList.remove("theme-transition");
      }, 360);
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      observer.disconnect();
      window.clearTimeout(cleanupTimer);
      document.documentElement.classList.remove("theme-transition");
    };
  }, []);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  useThemeSwitchTransition();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Dev-phase capture: forwards console errors/warnings to /api/dev/logs */}
      <DevConsoleCapture />
      {/* disableTransitionOnChange removed (§7): the provider-managed global
          transition freeze made theme switches snap. The scoped
          `theme-transition` class above animates the switch instead. */}
      <ThemeProvider
        attribute="data-theme"
        defaultTheme="dark"
        enableSystem={false}
      >
        {children}
        <Toaster position="top-center" richColors />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
