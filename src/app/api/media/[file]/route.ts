import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { mediaAsset } from "@/db/schema";
import { mediaDir, mimeForFilename } from "@/lib/media-storage";

export const runtime = "nodejs";

/**
 * Owner round §6 — public media serving for uploaded site assets.
 * Owner round §10 — video samples: mp4/webm join the allow-list and the
 * route answers single-range requests with 206 (Safari's <video> refuses a
 * plain 200 for mp4, and the owner reviews samples on an iPhone).
 *
 * GET /api/media/<filename> → streams the file with its registered mime
 * type. The filename pattern is enforced (UUID + extension), so there is no
 * filesystem traversal surface, and the mime type comes from the MediaAsset
 * row when present (fallback: extension map).
 */
const MEDIA_FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif|avif|svg|mp4|webm)$/i;

/** Single-range parser: bytes=a-b, bytes=a-, bytes=-suffix. Null = serve 200. */
function parseRange(
  header: string,
  size: number
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return null;
  let start: number;
  let end: number;
  if (rawStart === "") {
    const suffix = Number(rawEnd);
    if (suffix === 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start > end || start >= size) return null;
  return { start, end };
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ file: string }> }
) {
  const { file } = await ctx.params;

  // Strict allow-list: uuid(.jpg|.png|…|.mp4|.webm) only — blocks traversal
  // (/, .., \) and anything the library never wrote.
  if (!MEDIA_FILE_RE.test(file)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  try {
    const buffer = await readFile(path.join(mediaDir(), file));
    const asset = await db
      .select({ mimeType: mediaAsset.mimeType })
      .from(mediaAsset)
      .where(eq(mediaAsset.filename, file))
      .get();
    const mimeType =
      asset?.mimeType ?? mimeForFilename(file) ?? "application/octet-stream";
    const body = new Uint8Array(buffer);
    const baseHeaders: Record<string, string> = {
      "Content-Type": mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Accept-Ranges": "bytes",
    };

    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      const range = parseRange(rangeHeader, body.byteLength);
      if (range) {
        return new NextResponse(body.slice(range.start, range.end + 1), {
          status: 206,
          headers: {
            ...baseHeaders,
            "Content-Range": `bytes ${range.start}-${range.end}/${body.byteLength}`,
            "Content-Length": String(range.end - range.start + 1),
          },
        });
      }
      // Malformed range → per RFC 9110 ignore it and serve the full body.
    }

    return new NextResponse(body, { headers: baseHeaders });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}
