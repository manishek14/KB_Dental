import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { getDirection, routing } from "@/i18n/routing";
import { getSiteUrl, localeAlternates } from "@/lib/utils/site-url";
import { Providers } from "./providers";
import "@/styles/globals.css";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/**
 * Mobile platform layer: per-scheme status-bar color + edge-to-edge viewport
 * so env(safe-area-inset-*) is meaningful on notch devices (see Header).
 * interactive-widget=resizes-content: Android Chrome resizes the LAYOUT
 * viewport with the soft keyboard, so fixed-bottom surfaces (chat composer)
 * anchor above the keyboard natively; iOS is handled by the chat window's
 * visualViewport pin.
 */
export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#071e17" },
    { media: "(prefers-color-scheme: light)", color: "#f6f7f2" },
  ],
};

export async function generateMetadata({
  params,
}: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });

  return {
    metadataBase: new URL(getSiteUrl()),
    title: {
      default: t("title"),
      template: `%s | ${t("title")}`,
    },
    description: t("description"),
    alternates: localeAlternates(locale),
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const messages = await getMessages({ locale });

  return (
    <html
      lang={locale}
      dir={getDirection(locale)}
      // Tells Next.js this app opts into smooth scrolling, so it can
      // temporarily switch to `auto` during route transitions (prevents the
      // slow cross-page glide) while in-page anchor scrolling stays smooth.
      // Silences the Next.js dev warning "missing-data-scroll-behavior".
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Providers>
          <NextIntlClientProvider messages={messages}>
            {children}
          </NextIntlClientProvider>
        </Providers>
      </body>
    </html>
  );
}
