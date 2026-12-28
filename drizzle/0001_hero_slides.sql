-- Owner round §8 — Hero Slider CMS (additive: new table only, no existing
-- table is touched). Applied on boot by the Drizzle pipeline.

CREATE TABLE IF NOT EXISTS "HeroSlide" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "image" TEXT NOT NULL,
    "imageAlt" TEXT NOT NULL DEFAULT '',
    "titleStartFa" TEXT NOT NULL,
    "titleStartEn" TEXT NOT NULL,
    "titleStartAr" TEXT NOT NULL,
    "titleHighlightFa" TEXT NOT NULL DEFAULT '',
    "titleHighlightEn" TEXT NOT NULL DEFAULT '',
    "titleHighlightAr" TEXT NOT NULL DEFAULT '',
    "subtitleFa" TEXT NOT NULL DEFAULT '',
    "subtitleEn" TEXT NOT NULL DEFAULT '',
    "subtitleAr" TEXT NOT NULL DEFAULT '',
    "ctaVisible" BOOLEAN NOT NULL DEFAULT true,
    "textVisible" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
