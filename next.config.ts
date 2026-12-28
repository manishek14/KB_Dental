import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  // Task 0 (Prisma → Drizzle): @libsql/client carries a native .node binding
  // that must stay a runtime require (never bundled by Turbopack/webpack).
  serverExternalPackages: ["@libsql/client"],
  // irani-calendar v1.0.2 ships its stylesheet as
  // `src/JalaliDatePicker.js.css` while the component internally imports
  // `./JalaliDatePicker.css` (the docs' path). Alias the broken internal
  // request onto the real published file instead of forking the package.
  // irani-calendar ships raw JSX in its .js source — it must be transpiled
  // (otherwise the JSX silently degrades and the icons collapse into bare
  // function children) — hence transpilePackages alongside the alias.
  transpilePackages: ["irani-calendar"],
  turbopack: {
    resolveAlias: {
      // Key = the literal relative specifier the package imports.
      "./JalaliDatePicker.css":
        "./node_modules/irani-calendar/src/JalaliDatePicker.js.css",
    },
  },
  // Image optimizer: the production container exposes a tiny ephemeral disk,
  // and Next derives the image cache budget from free disk space when
  // maximumDiskCacheSize is unset — the budget collapses until every
  // optimized entry exceeds it, flooding the logs with
  // "Single item size exceeds maxSize" / "Failed to write image to cache".
  // Pin an explicit budget (256 MB) and a long minimum TTL so the deployed
  // site caches images stably instead of thrashing the LRU.
  images: {
    maximumDiskCacheSize: 256 * 1024 * 1024,
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
  },
  // TypeScript errors are fixed and must fail the build (no silent type drift).
  reactStrictMode: false,
  // The sandbox preview panel loads the dev server from a platform preview
  // origin (cross-origin to 127.0.0.1:3000). Without this, /_next/hmr and
  // dev assets are blocked with 403 — and in Next 16 the router GATES
  // hydration on the HMR socket, so the whole page stays non-interactive.
  allowedDevOrigins: ["127.0.0.1", "localhost", "*.space-z.ai", "*.zai-ai.site"],
  // Proxy the real Orchard Core backend (admin UI + REST API) through the
  // Next.js origin. The backend serves everything under its PathBase
  // /orchard (appsettings Banafsheh:PathBase). The sandbox platform edge
  // hijacks the literal /orchard prefix, so a clean /orchard-core alias is
  // kept as a fallback that the edge passes through to Next.js untouched.
  async redirects() {
    return [
      {
        // /logging -> the locale-prefixed dev log viewer (fa is the default
        // clinic locale). Implemented here because a root-level page.tsx
        // would require a root layout that conflicts with the [locale] one.
        source: "/logging",
        destination: "/fa/logging",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/orchard/:path*",
        destination: "http://127.0.0.1:3005/orchard/:path*",
      },
      {
        // Edge-safe alias (the platform edge never sees /orchard-core).
        source: "/orchard-core/:path*",
        destination: "http://127.0.0.1:3005/orchard/:path*",
      },
    ];
  },
};

export default withNextIntl(nextConfig);
