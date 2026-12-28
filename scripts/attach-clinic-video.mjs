/**
 * OWNER ROUND §10 — attach the owner's clinical portfolio video as an
 * official gallery sample through the SAME media pipeline the admin editor
 * uses (db/uploads/<uuid>.mp4 + MediaAsset row + /api/media URL).
 *
 * The video file itself is runtime media (gitignored db/uploads/) — it ships
 * to the deployed host inside the packaged db/ folder; this script only
 * needs to run ONCE per instance and is fully idempotent:
 *   - MediaAsset: matched on filename; file re-copied only when missing.
 *   - ContentGallery: matched on (titleEn, categoryKey) — never overwritten.
 *
 * Run: bun scripts/attach-clinic-video.mjs
 */
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { and, asc, eq } from "drizzle-orm";
import { contentGallery, mediaAsset } from "../src/db/schema";

// Task 0 (Prisma → Drizzle): same repo-root-anchored file URL the runtime
// client (src/lib/db.ts) resolves.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
let dbUrl = process.env.DATABASE_URL || "file:./db/custom.db";
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(repoRoot, dbUrl.slice(5))}`;
}
const client = createClient({ url: dbUrl });
await client.execute("PRAGMA foreign_keys = ON");
const db = drizzle(client);

// The owner's uploaded clinical video (workspace ./upload/ drop).
const SOURCE_VIDEO = path.join(
  process.cwd(),
  "upload",
  "hailuo-03_Realistic_Dental_Clinic_Portfolio_Video_10_Seconds_Create_a_highly_realistic_cli-0.mp4"
);

// mediaDir() contract: $DATA_DIR/uploads when set, else <cwd>/db/uploads.
const mediaDirPath = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, "uploads")
  : path.join(process.cwd(), "db", "uploads");

const SAMPLE = {
  titleFa: "تور تصویری کلینیک دندانپزشکی بنفشه",
  titleEn: "Banafsheh Dental Clinic Tour",
  titleAr: "جولة في عيادة بنفشة لطب الأسنان",
  descFa: "نگاهی کوتاه به فضای درمان کلینیک بنفشه؛ کادر درمان، تجهیزات و محیط آرام ما را قبل از اولین مراجعه ببینید.",
  descEn: "A short look inside the Banafsheh clinic — the treatment team, equipment and calm environment, before your first visit.",
  descAr: "نظرة قصيرة على داخل عيادة بنفشة — فريق العلاج والأجهزة والأجواء الهادئة قبل زيارتك الأولى.",
  categoryKey: "clinic",
  // Poster frame (committed build asset) doubles as the card cover so the
  // grid/showcase readers keep their existing contract.
  image: "/images/clinic-portfolio-poster.jpg",
  beforeImage: "",
  afterImage: "",
  isVideo: true,
  order: 4,
  published: true,
};

async function ensureMediaAsset() {
  const { size } = await stat(SOURCE_VIDEO);
  const existing = await db
    .select()
    .from(mediaAsset)
    .where(eq(mediaAsset.mimeType, "video/mp4"))
    .orderBy(asc(mediaAsset.createdAt))
    .get();
  if (existing) {
    // Keep the registered file fresh with the owner's current upload.
    await mkdir(mediaDirPath, { recursive: true });
    await copyFile(SOURCE_VIDEO, path.join(mediaDirPath, existing.filename));
    return existing.filename;
  }
  const filename = `${randomUUID()}.mp4`;
  await mkdir(mediaDirPath, { recursive: true });
  await copyFile(SOURCE_VIDEO, path.join(mediaDirPath, filename));
  await db.insert(mediaAsset).values({
    filename,
    url: `/api/media/${filename}`,
    mimeType: "video/mp4",
    sizeBytes: size,
  });
  return filename;
}

async function main() {
  const filename = await ensureMediaAsset();
  const videoUrl = `/api/media/${filename}`;

  const existing = await db
    .select()
    .from(contentGallery)
    .where(
      and(
        eq(contentGallery.titleEn, SAMPLE.titleEn),
        eq(contentGallery.categoryKey, SAMPLE.categoryKey)
      )
    )
    .get();
  if (existing) {
    console.log(`gallery sample already present (${existing.id}) — untouched`);
    console.log(`video url: ${existing.videoUrl}`);
    return;
  }

  const [row] = await db
    .insert(contentGallery)
    .values({ ...SAMPLE, videoUrl })
    .returning()
    .all();
  console.log(`created gallery video sample ${row.id}`);
  console.log(`video url: ${videoUrl}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => client.close());
