#!/usr/bin/env bun
/**
 * gen-svg-wrappers.ts — Stage G evidence packaging.
 *
 * Converts the verified UI screenshots (PNG) into self-contained SVG files:
 * JPEG (resized, q72) -> base64 -> <svg><image href="data:image/jpeg;base64,..."/></svg>
 *
 * Why SVG: the sandbox has no git credentials and no reachable image host,
 * so the GitHub-API mirror can only carry TEXT files. SVG is text, renders
 * on GitHub (raw URLs are camo-proxied) and embeds the raster losslessly
 * enough for review purposes. The original PNGs stay committed next to them.
 */
import sharp from "sharp";
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";

const SRC = "/home/z/phase18-baseline/.zscripts/phase18-stage-dg";
const OUT = join(SRC, "svg");
mkdirSync(OUT, { recursive: true });

// Max output width per class (keeps the API-mirrored payload small).
const MAX_W = (name: string) => (name.startsWith("1440") ? 720 : 390);

const pngs = readdirSync(SRC).filter((f) => f.endsWith(".png")).sort();

for (const name of pngs) {
  const src = join(SRC, name);
  const maxW = MAX_W(name);
  const img = sharp(src);
  const meta = await img.metadata();
  const w = Math.min(meta.width ?? maxW, maxW);
  const h = Math.round(((meta.height ?? 1) * w) / (meta.width ?? 1));
  const jpeg = await sharp(src).resize({ width: w, withoutEnlargement: true }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
  const b64 = jpeg.toString("base64");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<title>${name.replace(/\.png$/, "").replace(/_/g, " ")}</title>
<image width="${w}" height="${h}" href="data:image/jpeg;base64,${b64}" xlink:href="data:image/jpeg;base64,${b64}" preserveAspectRatio="xMidYMid meet"/>
</svg>
`;
  const out = join(OUT, name.replace(/\.png$/, ".svg"));
  writeFileSync(out, svg);
  console.log(
    `${name}: png=${statSync(src).size}B -> svg=${statSync(out).size}B (${w}x${h})`
  );
}
console.log("DONE");
