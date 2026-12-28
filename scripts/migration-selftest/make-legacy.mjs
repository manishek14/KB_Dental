/**
 * Seeds a THROWAWAY SQLite database with sample legacy Prisma rows for the
 * migration self-test. Run with DATABASE_URL pointing at the test file:
 *   DATABASE_URL="file:<abs-path>/legacy-test.db" node scripts/migration-selftest/make-legacy.mjs
 * (Never point it at the real database — the real one is never touched.)
 */
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { count } from "drizzle-orm";
import { contentDoctor, contentService } from "../../src/db/schema";

// Task 0 (Prisma → Drizzle): same repo-root-anchored file URL as db-migrate.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
let dbUrl = process.env.DATABASE_URL || "file:./db/custom.db";
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(repoRoot, dbUrl.slice(5))}`;
}
const client = createClient({ url: dbUrl });
await client.execute("PRAGMA foreign_keys = ON");
const db = drizzle(client);

async function main() {
  await db.delete(contentService);
  await db.delete(contentDoctor);

  await db.insert(contentService).values({
      slug: "svc-composite",
      titleFa: "ترمیم کامپوزیت",
      titleEn: "Composite Filling",
      titleAr: "حشوة كومبوزيت",
      descFa: "ترمیم هم‌رنگ دندان",
      descEn: "Tooth-colored filling",
      descAr: "حشوة بلون السن",
      icon: "composite",
      durationMin: 60,
      order: 1,
      published: true,
    });
  // durationMin is nullable — include a null to exercise the mapper
  await db.insert(contentService).values({
      slug: "svc-whitening",
      titleFa: "بلیچینگ دندان",
      titleEn: "Teeth Whitening",
      titleAr: "تبييض الأسنان",
      descFa: "روشن‌سازی دندان‌ها",
      descEn: "Whitening",
      descAr: "تبييض",
      icon: "whitening",
      durationMin: null,
      order: 2,
      published: true,
    });
  await db.insert(contentDoctor).values({
      slug: "doc-negar",
      nameFa: "دکتر نگار موسوی",
      nameEn: "Dr. Negar Mousavi",
      nameAr: "د.كتور نگار موسوی",
      specialtyFa: "ترمیمی و زیبایی",
      specialtyEn: "Restorative",
      specialtyAr: "ترميمي",
      bioFa: "متخصص ترمیمی",
      bioEn: "Restorative specialist",
      bioAr: "أخصائي ترميمي",
      image: "/images/doctor-1.png",
      order: 1,
      published: true,
    });
  await db.insert(contentDoctor).values({
      slug: "doc-amir",
      nameFa: "دکتر امیر کریمی",
      nameEn: "Dr. Amir Karimi",
      nameAr: "د.كتور امیر کریمی",
      specialtyFa: "ایمپلنت",
      specialtyEn: "Implantology",
      specialtyAr: "زراعة",
      bioFa: "جراح ایمپلنت",
      bioEn: "Implant surgeon",
      bioAr: "جراح زراعة",
      image: "/images/doctor-2.png",
      order: 2,
      published: true,
    });

  const s = (await db.select({ value: count() }).from(contentService))[0].value;
  const d = (await db.select({ value: count() }).from(contentDoctor))[0].value;
  console.log(`legacy seeded: ${s} services, ${d} doctors`);
  await client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
