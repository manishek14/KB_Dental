/**
 * OWNER ROUND (2026-12-30 §8) — boot-time attach of the owner's clinical
 * portfolio video as gallery sample #3, through the SAME media pipeline the
 * admin editor uses (uploads dir + MediaAsset row + /api/media URL with
 * Range 206 support).
 *
 * The video ships INSIDE the package (public/media/clinic-tour.mp4 — also
 * committed) and this script copies it into the instance media dir
 * ($DATA_DIR/uploads, else <cwd>/db/uploads), so a brand-new instance gets
 * the file even if $DATA_DIR was wiped. Fully idempotent — safe to run on
 * EVERY boot (start.sh calls it right after db/boot-db.mjs):
 *   - MediaAsset: matched on mimeType video/mp4; file re-copied fresh.
 *   - ContentGallery: matched on (titleEn, categoryKey="clinic"); the video
 *     URL is re-pointed at the registered file and the order pinned to 3
 *     (the owner's showcase slot) — never duplicated.
 *
 * Raw SQL via node:sqlite-compatible libsql client (NO src/ imports — the
 * cloud stage prunes the source tree; same contract as db/boot-db.mjs).
 *
 * Run: node db/attach-clinic-video.mjs   (wired in start.sh)
 */
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { createClient } from "@libsql/client";

let dbUrl = process.env.DATABASE_URL || `file:${path.join(process.env.DATA_DIR || process.cwd(), "custom.db")}`;
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(process.cwd(), dbUrl.slice(5))}`;
}
const client = createClient({ url: dbUrl });

// The packaged owner video (committed build asset).
const SOURCE_VIDEO = path.join(process.cwd(), "public", "media", "clinic-tour.mp4");

// mediaDir() contract: $DATA_DIR/uploads when set, else <cwd>/db/uploads.
const mediaDirPath = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, "uploads")
  : path.join(process.cwd(), "db", "uploads");

const SAMPLE = {
  titleFa: "تور تصویری کلینیک دندانپزشکی بنفشه",
  titleEn: "Banafsheh Dental Clinic Tour",
  titleAr: "جولة في عيادة بنفشة لطب الأسنان",
  // NOTE: ContentGallery has no titleDe column yet — German readers fall
  // back to the English title via pickLocalized's de→De→En→Fa chain.
  descFa: "نگاهی کوتاه به فضای درمان کلینیک بنفشه؛ کادر درمان، تجهیزات و محیط آرام ما را قبل از اولین مراجعه ببینید.",
  descEn: "A short look inside the Banafsheh clinic — the treatment team, equipment and calm environment, before your first visit.",
  descAr: "نظرة قصيرة على داخل عيادة بنفشة — فريق العلاج والأجهزة والأجواء الهادئة قبل زيارتك الأولى.",
  categoryKey: "clinic",
  // Poster frame (committed build asset) doubles as the card cover so the
  // grid/showcase readers keep their existing contract.
  image: "/images/clinic-portfolio-poster.jpg",
  beforeImage: "",
  afterImage: "",
  isVideo: 1,
  // Owner: the video IS showcase sample #3 — pin the order on every boot.
  order: 3,
  published: 1,
};

async function ensureMediaAsset() {
  const { size } = await stat(SOURCE_VIDEO);
  await mkdir(mediaDirPath, { recursive: true });
  const existing = await client.execute({
    sql: "SELECT id, filename FROM MediaAsset WHERE mimeType = 'video/mp4' ORDER BY createdAt LIMIT 1",
    args: [],
  });
  if (existing.rows.length > 0) {
    const filename = String(existing.rows[0].filename);
    // Keep the registered file fresh with the packaged owner video.
    await copyFile(SOURCE_VIDEO, path.join(mediaDirPath, filename));
    return filename;
  }
  const filename = `${randomUUID()}.mp4`;
  await copyFile(SOURCE_VIDEO, path.join(mediaDirPath, filename));
  await client.execute({
    sql: "INSERT INTO MediaAsset (id, filename, url, mimeType, sizeBytes, createdAt) VALUES (?, ?, ?, 'video/mp4', ?, ?)",
    args: [randomUUID(), filename, `/api/media/${filename}`, size, Date.now()],
  });
  return filename;
}

async function main() {
  const filename = await ensureMediaAsset();
  const videoUrl = `/api/media/${filename}`;

  const existing = await client.execute({
    sql: 'SELECT id, videoUrl, "order" FROM ContentGallery WHERE titleEn = ? AND categoryKey = ? LIMIT 1',
    args: [SAMPLE.titleEn, SAMPLE.categoryKey],
  });

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    // Re-pin placement + video pointer (idempotent, no duplicate rows).
    if (String(row.videoUrl) !== videoUrl || Number(row.order) !== SAMPLE.order) {
      await client.execute({
        sql: 'UPDATE ContentGallery SET videoUrl = ?, "order" = ?, updatedAt = ? WHERE id = ?',
        args: [videoUrl, SAMPLE.order, Date.now(), String(row.id)],
      });
      console.log(
        `clinic video sample re-pinned (${String(row.id)}) -> ${videoUrl}, order ${SAMPLE.order}`
      );
    } else {
      console.log(`clinic video sample already pinned (${String(row.id)})`);
    }
    return;
  }

  await client.execute({
    sql: `INSERT INTO ContentGallery
            (id, titleFa, titleEn, titleAr, descFa, descEn, descAr,
             categoryKey, image, beforeImage, afterImage, isVideo, videoUrl,
             "order", published, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      randomUUID(),
      SAMPLE.titleFa,
      SAMPLE.titleEn,
      SAMPLE.titleAr,
      SAMPLE.descFa,
      SAMPLE.descEn,
      SAMPLE.descAr,
      SAMPLE.categoryKey,
      SAMPLE.image,
      SAMPLE.beforeImage,
      SAMPLE.afterImage,
      SAMPLE.isVideo,
      videoUrl,
      SAMPLE.order,
      SAMPLE.published,
      Date.now(),
      Date.now(),
    ],
  });
  console.log(`created clinic video gallery sample (order ${SAMPLE.order})`);
}

main()
  .catch((error) => {
    console.error("attach-clinic-video failed:", error?.message ?? error);
    process.exit(1);
  })
  .finally(() => client.close());
