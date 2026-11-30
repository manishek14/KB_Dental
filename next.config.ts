import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Proxy the real Orchard Core backend (admin UI + REST API) through the
  // Next.js origin so the preview panel can reach it at /orchard.
  async rewrites() {
    return [
      {
        source: "/orchard/:path*",
        destination: "http://127.0.0.1:3005/orchard/:path*",
      },
    ];
  },
};

export default withNextIntl(nextConfig);
