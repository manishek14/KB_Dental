/**
 * Banafsheh sandbox gateway router (port 8181).
 *
 * The platform edge (root Caddy) forwards /orchard/* to this port. This router
 * sends those requests to the Orchard Core backend (port 3005, which serves
 * under the /orchard path base) and everything else to the Next.js frontend
 * (port 3000). It mirrors the routing rules of the project Caddyfile.
 */
const ORCHARD_UPSTREAM = "http://127.0.0.1:3005";
const FRONTEND_UPSTREAM = "http://127.0.0.1:3000";
const PORT = 8181;

/**
 * Orchard Core serves under the "/orchard" path base (the prefix the platform
 * edge forwards), while the backend historically also answered on
 * "/orchard-core/*". Rewrite the legacy prefix to the canonical one when
 * proxying so BOTH prefixes reach the backend correctly.
 */
function orchardPath(pathname: string): string {
  if (pathname === "/orchard-core") return "/orchard";
  if (pathname.startsWith("/orchard-core/")) {
    return "/orchard" + pathname.slice("/orchard-core".length);
  }
  return pathname; // "/orchard..." passes through unchanged
}

async function proxy(req: Request, upstream: string, pathname: string): Promise<Response> {
  const url = new URL(req.url);
  const target = upstream + pathname + url.search;

  if (req.method === "GET" || req.method === "HEAD") {
    return fetch(target, {
      method: req.method,
      headers: req.headers,
      redirect: "manual",
    });
  }

  const body = await req.arrayBuffer();
  return fetch(target, {
    method: req.method,
    headers: req.headers,
    body,
    redirect: "manual",
  });
}

Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  async fetch(req) {
    try {
      const url = new URL(req.url);
      const isOrchard =
        url.pathname === "/orchard" ||
        url.pathname.startsWith("/orchard/") ||
        url.pathname === "/orchard-core" ||
        url.pathname.startsWith("/orchard-core/");
      const pathname = isOrchard ? orchardPath(url.pathname) : url.pathname;
      return await proxy(req, isOrchard ? ORCHARD_UPSTREAM : FRONTEND_UPSTREAM, pathname);
    } catch (err) {
      console.error("gateway upstream error:", err);
      return new Response(
        JSON.stringify({ error: "gateway_upstream_unavailable" }),
        { status: 502, headers: { "content-type": "application/json" } },
      );
    }
  },
});

console.log(
  `[gateway-router] listening on :${PORT}  (orchard -> 3005, frontend -> 3000)`,
);
