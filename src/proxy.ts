import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

/**
 * Next.js 16 uses proxy.ts (the successor of middleware.ts).
 * It localizes incoming requests and redirects "/" to the default locale (fa).
 */
export default createMiddleware(routing);

export const config = {
  matcher: "/((?!api|orchard|_next|_vercel|.*\\..*).*)",
};
