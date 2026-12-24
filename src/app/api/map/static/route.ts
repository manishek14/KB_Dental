/**
 * Owner round 7 §13 — Neshan location map for the footer «راه‌های ارتباطی».
 *
 * SERVER-ONLY PROXY: the NESHAN_API_KEY lives in the gitignored sms.env
 * (exported by start.sh's allow-list) and is used HERE, never in browser JS —
 * the client only ever sees /api/map/static?lat=..&lng=..&zoom=..&w=..&h=..
 *
 * Endpoint contract (probed 2026-12-24 with the owner's service key):
 *   - GET https://api.neshan.org/v1/static (query: key,type,center,width,
 *     height,zoom,marker) — authoritative static-map service.
 *   - v2/static (lat/lng shape) tried as a secondary carrier.
 *   - The owner's SERVICE key is accepted by the geocoder (used once to pin
 *     the clinic coordinates in constants.ts) but the static-map service
 *     rejects it with an access-denied page. Fail-soft contract (owner):
 *     the route then serves a small self-contained SVG placeholder —
 *     a styled glass pin card, NEVER a broken image — while the address text
 *     and the «مسیریابی» Neshan deep link in the footer keep working.
 *
 * Successful responses are CDN-cacheable (s-maxage=1 day) so the map is
 * fetched at most daily per edge node.
 */

const NESHAN_STATIC_V1 = "https://api.neshan.org/v1/static";
const NESHAN_STATIC_V2 = "https://api.neshan.org/v2/static";

/** Fetch budget — the footer must never hang on the map. */
const NESHAN_TIMEOUT_MS = Number(process.env.NESHAN_FETCH_TIMEOUT_MS ?? 8_000);

function placeholderSvg(width: number, height: number): Response {
  // Glassy fail-soft card: brand-dark surface, hairline gold rim, a gold
  // location pin and a soft halo. No text (font-independent), no broken img.
  const cx = width / 2;
  const cy = height / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a2b21"/>
      <stop offset="1" stop-color="#07261d"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#d4af37" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#d4af37" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <circle cx="${cx}" cy="${cy}" r="${Math.min(width, height) * 0.42}" fill="url(#halo)"/>
  <g transform="translate(${cx} ${cy - 10})">
    <path d="M0-34C-16-34-26-22-26-9-26 6-11 22 0 34 11 22 26 6 26-9 26-22 16-34 0-34Z" fill="#d4af37" opacity="0.92"/>
    <circle cx="0" cy="-10" r="9" fill="#07261d"/>
  </g>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#d4af37" stroke-opacity="0.35" rx="10"/>
</svg>`;
  return new Response(svg, {
    status: 200,
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // The placeholder depends on the current key/API state — retry soon,
      // never long-cache a degradation.
      "cache-control": "public, max-age=300, s-maxage=300",
    },
  });
}

async function neshanImage(url: string): Promise<Response | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), NESHAN_TIMEOUT_MS);
  });
  try {
    const res = (await Promise.race([fetch(url), timeout])) as
      | globalThis.Response
      | null;
    if (!res || !res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return null;
    const body = await res.arrayBuffer();
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": type,
        "cache-control": "public, max-age=86400, s-maxage=86400, immutable",
      },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const zoom = Math.min(18, Math.max(10, Math.round(Number(params.get("zoom")) || 15)));
  const width = Math.min(640, Math.max(120, Math.round(Number(params.get("width")) || 560)));
  const height = Math.min(400, Math.max(120, Math.round(Number(params.get("height")) || 280)));

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return placeholderSvg(width, height);
  }

  const key = process.env.NESHAN_API_KEY?.trim();
  if (!key) return placeholderSvg(width, height);

  // Primary carrier: v1 static (key/type/center/width/height/zoom/marker).
  const v1 = await neshanImage(
    `${NESHAN_STATIC_V1}?key=${encodeURIComponent(key)}&type=standard` +
      `&center=${lat},${lng}&width=${width}&height=${height}&zoom=${zoom}&marker=1`,
  );
  if (v1) return v1;

  // Secondary carrier: v2 static (lat/lng shape) in case the owner's panel
  // provisions a key for the newer route.
  const v2 = await neshanImage(
    `${NESHAN_STATIC_V2}?key=${encodeURIComponent(key)}&width=${width}` +
      `&height=${height}&zoom=${zoom}&lat=${lat}&lng=${lng}&marker=1`,
  );
  if (v2) return v2;

  // Fail-soft (owner contract): keep the address text working, no broken img.
  return placeholderSvg(width, height);
}
