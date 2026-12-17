import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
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
