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
  // Next.js origin. The sandbox platform edge hijacks the literal /orchard
  // prefix (it dials a dedicated backend port that is unreachable here), so
  // the backend lives under the clean /orchard-core path instead, which the
  // edge passes through to Next.js normally.
  async rewrites() {
    return [
      {
        source: "/orchard-core/:path*",
        destination: "http://127.0.0.1:3005/orchard-core/:path*",
      },
      {
        // Legacy local path kept working (the platform edge never sees it).
        source: "/orchard/:path*",
        destination: "http://127.0.0.1:3005/orchard-core/:path*",
      },
    ];
  },
};

export default withNextIntl(nextConfig);
