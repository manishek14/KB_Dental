/**
 * Seeds a THROWAWAY SQLite database with sample legacy Prisma rows for the
 * migration self-test. Run with DATABASE_URL pointing at the test file:
 *   DATABASE_URL="file:<abs-path>/legacy-test.db" node scripts/migration-selftest/make-legacy.mjs
 * (Never point it at the real database — the real one is never touched.)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  await db.contentService.deleteMany();
  await db.contentDoctor.deleteMany();

  await db.contentService.create({
    data: {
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
    },
  });
  // durationMin is nullable — include a null to exercise the mapper
  await db.contentService.create({
    data: {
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
    },
  });
  await db.contentDoctor.create({
    data: {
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
    },
  });
  await db.contentDoctor.create({
    data: {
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
    },
  });

  const s = await db.contentService.count();
  const d = await db.contentDoctor.count();
  console.log(`legacy seeded: ${s} services, ${d} doctors`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
