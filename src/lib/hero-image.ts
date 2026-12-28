import { readFile } from "node:fs/promises";
import path from "node:path";
import { mediaDir } from "@/lib/media-storage";

/**
 * Owner round §8 — server-side hero image validation.
 *
 * The admin picks from the media library (/api/media/<uuid>.<ext>); the API
 * re-reads the stored file and verifies LANDSCAPE ~16:9 with a 1920×1080
 * minimum before a slide may use it — a portrait or tiny upload is rejected
 * with a machine reason instead of being silently stretched by the hero.
 *
 * PNG: IHDR width/height at fixed offsets. JPEG: scan for a SOFn segment.
 * Anything else (webp/gif...) is rejected for the hero — the media library
 * accepts them for other surfaces, the hero needs the exact contract.
 */

export interface ImageDimensions {
  width: number;
  height: number;
}

export function readPngDimensions(
  buf: Buffer
): ImageDimensions | null {
  // PNG signature + IHDR: width @16, height @20 (big-endian).
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export function readJpegDimensions(
  buf: Buffer
): ImageDimensions | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 carry dimensions.
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    const segmentLength = buf.readUInt16BE(offset + 2);
    offset += 2 + segmentLength;
  }
  return null;
}

/** Hero contract: 16:9 ±10%, at least 1920×1080, landscape. */
export function isHeroUsableDimensions(d: ImageDimensions): boolean {
  if (d.width < 1920 || d.height < 1080) return false;
  if (d.width <= d.height) return false;
  const ratio = d.width / d.height;
  return Math.abs(ratio - 16 / 9) <= 16 / 9 * 0.1;
}

/**
 * Validate a media-library URL for hero use. Returns null when usable,
 * otherwise a machine reason for the admin UI.
 */
export async function validateHeroImage(
  image: string
): Promise<string | null> {
  const match = /^\/api\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(png|jpe?g)$/i.exec(
    image,
  );
  if (!match) {
    return "HERO_IMAGE_INVALID_SOURCE";
  }
  const ext = match[2].toLowerCase();
  try {
    const buf = await readFile(
      path.join(mediaDir(), `${match[1]}.${ext === "jpg" ? "jpg" : ext}`),
    );
    const dims =
      ext === "png" ? readPngDimensions(buf) : readJpegDimensions(buf);
    if (!dims) return "HERO_IMAGE_UNREADABLE";
    if (!isHeroUsableDimensions(dims)) {
      return "HERO_IMAGE_DIMENSIONS";
    }
    return null;
  } catch {
    return "HERO_IMAGE_MISSING";
  }
}
