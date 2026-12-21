import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { mediaDir, mimeForFilename } from "@/lib/media-storage";

export const runtime = "nodejs";

/**
 * Owner round §6 — public media serving for uploaded site assets.
 *
 * GET /api/media/<filename> → streams the file with its registered mime
 * type. The filename pattern is enforced (UUID + extension), so there is no
 * filesystem traversal surface, and the mime type comes from the MediaAsset
 * row when present (fallback: extension map).
 */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ file: string }> }
) {
  const { file } = await ctx.params;

  // Strict allow-list: uuid(.jpg|.png|…) only — blocks traversal (/, .., \)
  // and anything the library never wrote.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif|avif|svg)$/i.test(file)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  try {
    const buffer = await readFile(path.join(mediaDir(), file));
    const asset = await db.mediaAsset.findUnique({
      where: { filename: file },
      select: { mimeType: true },
    });
    const mimeType =
      asset?.mimeType ?? mimeForFilename(file) ?? "application/octet-stream";
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
}
