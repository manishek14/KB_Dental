import { NextResponse } from "next/server";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { mediaAsset } from "@/db/schema";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import {
  ensureMediaDir,
  extensionForMime,
  MEDIA_ACCEPTED_MIMES,
  MEDIA_MAX_BYTES,
} from "@/lib/media-storage";

export const runtime = "nodejs";

/**
 * Owner round §6 — admin media manager (WordPress-like media library).
 *
 * GET  /api/admin/media  → previously uploaded site media (newest first)
 * POST /api/admin/media  → multipart upload (single "file" field per call;
 *                          the editor sends files sequentially so each gets
 *                          a deterministic gallery position)
 *
 * ADMIN ROLE REQUIRED (guardAdminApi). Files land in the instance DATA dir
 * with server-generated cuid names; the original filename is metadata only.
 */
export async function GET() {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const assets = await db
    .select({
      id: mediaAsset.id,
      url: mediaAsset.url,
      filename: mediaAsset.filename,
      mimeType: mediaAsset.mimeType,
      sizeBytes: mediaAsset.sizeBytes,
      createdAt: mediaAsset.createdAt,
    })
    .from(mediaAsset)
    .orderBy(desc(mediaAsset.createdAt))
    .limit(200);
  return NextResponse.json({ ok: true, data: assets });
}

export async function POST(request: Request) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "INVALID_FORM" },
      { status: 400 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "NO_FILE" }, { status: 400 });
  }
  if (!MEDIA_ACCEPTED_MIMES.includes(file.type)) {
    return NextResponse.json(
      { ok: false, error: "UNSUPPORTED_TYPE" },
      { status: 415 }
    );
  }
  if (file.size > MEDIA_MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "TOO_LARGE" }, { status: 413 });
  }

  const ext = extensionForMime(file.type);
  if (!ext) {
    return NextResponse.json(
      { ok: false, error: "UNSUPPORTED_TYPE" },
      { status: 415 }
    );
  }

  // Server-generated name — user input never touches the filesystem path.
  const filename = `${randomUUID()}${ext}`;
  const dir = await ensureMediaDir();
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, filename), buffer);

  const [asset] = await db
    .insert(mediaAsset)
    .values({
      filename,
      url: `/api/media/${filename}`,
      mimeType: file.type,
      sizeBytes: file.size,
    })
    .returning({
      id: mediaAsset.id,
      url: mediaAsset.url,
      filename: mediaAsset.filename,
      mimeType: mediaAsset.mimeType,
      sizeBytes: mediaAsset.sizeBytes,
      createdAt: mediaAsset.createdAt,
    })
    .all();

  return NextResponse.json({ ok: true, data: asset }, { status: 201 });
}
