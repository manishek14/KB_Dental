/**
 * Owner round 7 §13 + new round §5/§6 — real in-page map surface for the
 * footer «راه‌های ارتباطی».
 *
 * SERVER-ONLY PROXY: the NESHAN_API_KEY lives in the gitignored sms.env
 * (exported by start.sh's allow-list) and is used HERE, never in browser JS —
 * the client only ever sees /api/map/static?lat=..&lng=..&zoom=..&w=..&h=..
 *
 * Carrier chain (owner new round §5/§6: «地图必须在页内可见» — a real map
 * surface must be visible in-page; the old bare glass-pin placeholder is the
 * LAST resort only):
 *   1. Neshan v1 static (key,type,center,width,height,zoom,marker) — the
 *      authoritative Neshan carrier; serves the moment the owner's panel key
 *      is provisioned for the static service (probed 2026-12-24: service key
 *      accepted by geocoder, rejected by static → see live probe 2026-12-26,
 *      the deployed route still degrades).
 *   2. Neshan v2 static (lat/lng shape) — secondary Neshan carrier.
 *   3. OpenStreetMap raster-tile mosaic, composited server-side with sharp:
 *      the neighborhood tiles around the clinic point are stitched, cropped
 *      to the requested size and finished with the clinic's gold pin and an
 *      OSM attribution chip. The key never appears; tile usage is light and
 *      response-cached (s-maxage=1 day). This is what currently renders the
 *      real in-page map after the static-service 403.
 *   4. Fail-soft glass-pin SVG placeholder (never a broken image) — only if
 *      every tile carrier fails (e.g. total egress outage).
 *
 * Successful responses of carriers 1–3 are CDN-cacheable (s-maxage=1 day) so
 * the map is fetched at most daily per edge node.
 */

import sharp from "sharp";

const NESHAN_STATIC_V1 = "https://api.neshan.org/v1/static";
const NESHAN_STATIC_V2 = "https://api.neshan.org/v2/static";
const OSM_TILE = "https://tile.openstreetmap.org";

/** Fetch budget — the footer must never hang on the map. */
const NESHAN_TIMEOUT_MS = Number(process.env.NESHAN_FETCH_TIMEOUT_MS ?? 8_000);
const TILE_TIMEOUT_MS = Math.min(NESHAN_TIMEOUT_MS, 5_000);
const TILE_SIZE = 256;
/** OSM tile usage policy: an honest, contactable User-Agent. */
const TILE_UA =
  "BanafshehDentalClinic-footer-map/1.0 (https://banafshehdentalclinic.ir; contact: bahar.sepehr98898@gmail.com)";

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

function imageResponse(body: ArrayBuffer | Buffer, type: string): Response {
  return new Response(body as BodyInit, {
    status: 200,
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=86400, s-maxage=86400, immutable",
    },
  });
}

async function neshanImage(url: string): Promise<Response | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), NESHAN_TIMEOUT_MS);
  });
  try {
    const res = (await Promise.race([
      fetch(url, { cache: "no-store" }),
      timeout,
    ])) as globalThis.Response | null;
    if (!res || !res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return null;
    const body = await res.arrayBuffer();
    return imageResponse(body, type);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Web-mercator helpers: the clinic point in global 256px-tile pixels. */
function lngToPx(lng: number, z: number): number {
  return ((lng + 180) / 360) * TILE_SIZE * 2 ** z;
}
function latToPx(lat: number, z: number): number {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE_SIZE * 2 ** z;
}

async function fetchTile(
  z: number,
  x: number,
  y: number,
): Promise<Buffer | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TILE_TIMEOUT_MS);
  });
  try {
    const res = (await Promise.race([
      // no-store: this proxy owns caching via its own cache-control headers;
      // a framework-level fetch cache must never serve a stale/partial tile.
      fetch(`${OSM_TILE}/${z}/${x}/${y}.png`, {
        headers: { "user-agent": TILE_UA, accept: "image/png" },
        cache: "no-store",
      }),
      timeout,
    ])) as globalThis.Response | null;
    if (!res || !res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // Decode-validate: a real raster tile decodes to a full 256×256 image.
    // Truncated/blank/error responses are rejected so the all-or-nothing
    // mosaic never paints a beige hole into the map.
    const meta = await sharp(buf).metadata();
    if (meta.width !== TILE_SIZE || meta.height !== TILE_SIZE) return null;
    return buf;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pin + attribution finish drawn over the stitched tiles. The gold pin's TIP
 * sits exactly on the clinic point (canvas center); the halo keeps it visible
 * on any tile style and the attribution chip honors the OSM tile policy.
 */
function mapOverlaySvg(width: number, height: number): Buffer {
  const cx = width / 2;
  const cy = height / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0.5" stop-color="#d4af37" stop-opacity="0.30"/>
      <stop offset="1" stop-color="#d4af37" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="${cx}" cy="${cy}" r="48" fill="url(#halo)"/>
  <ellipse cx="${cx}" cy="${cy + 3}" rx="15" ry="5" fill="#000000" opacity="0.25"/>
  <g transform="translate(${cx} ${cy})">
    <path d="M0,0C-2.5,-7-13,-13.5-13,-23A13,13 0 1 1 13,-23C13,-13.5 2.5,-7 0,0Z" fill="#d4af37" stroke="#ffffff" stroke-opacity="0.9" stroke-width="1.5"/>
    <circle cx="0" cy="-23" r="4.5" fill="#0a2b21"/>
  </g>
  <g>
    <rect x="${width - 122}" y="${height - 24}" width="114" height="18" rx="9" fill="#000000" opacity="0.55"/>
    <text x="${width - 65}" y="${height - 11}" font-family="DejaVu Sans, Arial, sans-serif" font-size="10" fill="#ffffff" text-anchor="middle">&#169; OpenStreetMap</text>
  </g>
</svg>`;
  return Buffer.from(svg);
}

/**
 * Carrier 3 — real-tile mosaic: all tiles covering the requested viewport
 * around the clinic point are fetched in parallel, stitched with sharp,
 * cropped to the exact size and finished with the pin/attribution overlay.
 * All-or-nothing: one missing tile means "not a real map", so we degrade.
 */
async function osmMosaic(
  lat: number,
  lng: number,
  zoom: number,
  width: number,
  height: number,
): Promise<Response | null> {
  const z = Math.min(17, Math.max(12, Math.round(zoom)));
  const cx = lngToPx(lng, z);
  const cy = latToPx(lat, z);
  const maxX = 2 ** z - 1;
  const x0 = Math.max(0, Math.floor((cx - width / 2) / TILE_SIZE));
  const x1 = Math.min(maxX, Math.floor((cx + width / 2) / TILE_SIZE));
  const y0 = Math.max(0, Math.floor((cy - height / 2) / TILE_SIZE));
  const y1 = Math.min(maxX, Math.floor((cy + height / 2) / TILE_SIZE));
  if (x1 < x0 || y1 < y0) return null;

  const jobs: Promise<Buffer | null>[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) jobs.push(fetchTile(z, x, y));
  }
  const tiles = await Promise.all(jobs);
  if (tiles.some((t) => t === null)) return null;

  // Jobs were submitted x-outer/y-inner (column-major); the layer offset for
  // buffer i must follow the SAME order or tiles land on wrong coordinates.
  const rows = y1 - y0 + 1;
  const layers = tiles.map((buf, i) => {
    const x = x0 + Math.floor(i / rows);
    const y = y0 + (i % rows);
    return {
      input: buf as Buffer,
      left: Math.round(x * TILE_SIZE - cx + width / 2),
      top: Math.round(y * TILE_SIZE - cy + height / 2),
    };
  });
  layers.push({ input: mapOverlaySvg(width, height), left: 0, top: 0 });

  try {
    const png = await sharp({
      create: { width, height, channels: 3, background: "#e8e6e1" },
    })
      .composite(layers)
      .png({ compressionLevel: 9 })
      .toBuffer();
    return imageResponse(png, "image/png");
  } catch {
    return null;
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

  // Carrier 1: v1 static (key/type/center/width/height/zoom/marker).
  if (key) {
    const v1 = await neshanImage(
      `${NESHAN_STATIC_V1}?key=${encodeURIComponent(key)}&type=standard` +
        `&center=${lat},${lng}&width=${width}&height=${height}&zoom=${zoom}&marker=1`,
    );
    if (v1) return v1;

    // Carrier 2: v2 static (lat/lng shape) in case the owner's panel
    // provisions a key for the newer route.
    const v2 = await neshanImage(
      `${NESHAN_STATIC_V2}?key=${encodeURIComponent(key)}&width=${width}` +
        `&height=${height}&zoom=${zoom}&lat=${lat}&lng=${lng}&marker=1`,
    );
    if (v2) return v2;
  }

  // Carrier 3: real OSM tile mosaic — keeps the owner's «map must be visible
  // in-page» contract true while the static service key stays unprovisioned.
  const mosaic = await osmMosaic(lat, lng, zoom, width, height);
  if (mosaic) return mosaic;

  // Fail-soft (last resort): keep the address text working, no broken img.
  return placeholderSvg(width, height);
}
