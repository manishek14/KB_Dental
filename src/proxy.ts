import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";

/**
 * Next.js 16 uses proxy.ts (the successor of middleware.ts).
 *
 * Two responsibilities:
 *  1. Localizes incoming requests and redirects "/" to the default locale (fa).
 *  2. Light gate for protected areas (/admin, /dashboard): anonymous visitors
 *     (no session cookies at all) are bounced to the login screen BEFORE any
 *     admin/patient markup is rendered. The real authorization (admin role
 *     vs. patient) still happens server-side in the layouts and API routes —
 *     this is only a cheap first line, not the security boundary.
 */

const intlMiddleware = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const firstSegment = pathname.split("/")[1] ?? "";

  // Strip the locale prefix if present to inspect the real path.
  const isLocaleSegment = (routing.locales as readonly string[]).includes(
    firstSegment
  );
  const rest = isLocaleSegment
    ? "/" + (pathname.split("/").slice(2).join("/") || "")
    : pathname;

  // GET "/" must answer 200 directly: platform health checks (ZCode Sites
  // warmup) treat a 307 locale redirect as a failed readiness probe. Rewrite
  // to the default locale's page instead of redirecting, so visitors and
  // health probes get the fully rendered page at the clean "/" URL.
  if (pathname === "/") {
    return NextResponse.rewrite(
      new URL(`/${routing.defaultLocale}`, request.nextUrl.origin)
    );
  }

  const isProtected =
    rest === "/admin" ||
    rest.startsWith("/admin/") ||
    rest === "/dashboard" ||
    rest.startsWith("/dashboard/");

  if (isProtected) {
    const hasSession =
      request.cookies.has("bs_access") || request.cookies.has("bs_refresh");

    if (!hasSession) {
      const locale = isLocaleSegment ? firstSegment : routing.defaultLocale;
      const loginUrl = new URL(`/${locale}/login`, request.nextUrl.origin);
      return NextResponse.redirect(loginUrl);
    }
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: "/((?!api|orchard|_next|_vercel|.*\\..*).*)",
};
