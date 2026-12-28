import { mkdir } from "node:fs/promises";
import path from "node:path";

/**
 * Owner round §6 — site media storage.
 *
 * Uploads are written to the instance's DATA directory (the same volume the
 * SQLite database lives on) so they survive restarts in the cloud runtime:
 *   - deployed host: $DATA_DIR/uploads (/app/data/uploads)
 *   - sandbox dev:   <project>/db/uploads
 *
 * Filenames are generated server-side (cuid + sanitized extension) — the
 * original user-supplied name is NEVER used as a path. Files are served
 * through /api/media/<filename>, which resolves the mime type from the
 * MediaAsset row (no filesystem traversal possible).
 */
export function mediaDir(): string {
  const dataDir = process.env.DATA_DIR;
  if (dataDir) return path.join(dataDir, "uploads");
  return path.join(process.cwd(), "db", "uploads");
}

export async function ensureMediaDir(): Promise<string> {
  const dir = mediaDir();
  await mkdir(dir, { recursive: true });
  return dir;
}

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "image/svg+xml": ".svg",
  // Owner round 7 §7 — portfolio video samples (gallery video mode).
  "video/mp4": ".mp4",
  "video/webm": ".webm",
};

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  // §10 — video samples registered through the media pipeline.
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

export function extensionForMime(mime: string): string | null {
  return EXT_BY_MIME[mime] ?? null;
}

export function mimeForFilename(filename: string): string | null {
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  return MIME_BY_EXT[ext] ?? null;
}

/** Owner-configurable per-file ceiling: 8 MB is plenty for editorial photos. */
export const MEDIA_MAX_BYTES = 64 * 1024 * 1024; // stills + short mp4 samples (§7)

export const MEDIA_ACCEPTED_MIMES = Object.keys(EXT_BY_MIME);
