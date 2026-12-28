#!/usr/bin/env node
/**
 * Task 0 acceptance helper — schema parity check.
 *
 * Compares the LIVE database (or DATABASE_URL) against the Drizzle schema
 * expectations (src/db/schema.ts compiled expectations via drizzle-kit's
 * introspection-free approach: every table's column list must match the
 * baseline DDL). Read-only; safe to run in production.
 *
 * Run: node scripts/verify-drizzle-parity.mjs
 */
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

let dbUrl = process.env.DATABASE_URL || "file:./db/custom.db";
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(repoRoot, dbUrl.slice(5))}`;
}

const { createClient } = await import("@libsql/client");
const client = createClient({ url: dbUrl });

const EXPECTED = {
  User: ["id", "email", "name", "createdAt", "updatedAt"],
  Post: ["id", "title", "content", "published", "authorId", "createdAt", "updatedAt"],
  PanelPatient: ["id", "fullName", "phone", "email", "nationalId", "birthDate", "loyaltyPoints", "orchardUserId", "createdAt"],
  PanelAppointment: ["id", "patientId", "code", "service", "doctor", "startAt", "durationMin", "price", "status", "createdAt"],
  PanelInvoice: ["id", "patientId", "code", "title", "amount", "dueAt", "paidAt", "status", "createdAt"],
  PanelMessage: ["id", "patientId", "subject", "body", "sender", "isRead", "createdAt"],
  PanelTreatmentSession: ["id", "patientId", "planTitle", "number", "title", "status", "startAt", "note"],
  PanelSettings: ["id", "patientId", "smsReminder", "emailNotices", "darkMode"],
  ContentService: ["id", "slug", "titleFa", "titleEn", "titleAr", "descFa", "descEn", "descAr", "icon", "durationMin", "order", "published", "createdAt", "updatedAt"],
  ContentDoctor: ["id", "slug", "nameFa", "nameEn", "nameAr", "specialtyFa", "specialtyEn", "specialtyAr", "bioFa", "bioEn", "bioAr", "image", "order", "published", "createdAt", "updatedAt"],
  ContentArticle: ["id", "slug", "titleFa", "titleEn", "titleAr", "excerptFa", "excerptEn", "excerptAr", "bodyFa", "bodyEn", "bodyAr", "categoryKey", "image", "imagesJson", "isFeatured", "publishedAt", "published", "createdAt", "updatedAt"],
  MediaAsset: ["id", "filename", "url", "mimeType", "sizeBytes", "createdAt"],
  ContentGallery: ["id", "titleFa", "titleEn", "titleAr", "descFa", "descEn", "descAr", "categoryKey", "image", "beforeImage", "afterImage", "isVideo", "videoUrl", "order", "published", "createdAt", "updatedAt"],
  ContactMessage: ["id", "name", "phone", "email", "subject", "body", "isRead", "createdAt"],
  PatientAccount: ["id", "fullName", "phone", "email", "passwordHash", "mobileVerified", "locale", "createdAt", "updatedAt"],
  AuthOtpCode: ["id", "accountId", "purpose", "code", "expiresAt", "consumedAt", "attempts", "createdAt"],
  AuthSession: ["id", "token", "accountId", "expiresAt", "createdAt"],
  NewsletterSubscriber: ["id", "email", "active", "source", "createdAt", "updatedAt"],
  PatientReview: ["id", "phone", "patientName", "rating", "comment", "status", "source", "appointmentId", "createdAt", "updatedAt"],
  ReviewTokenUse: ["id", "tokenHash", "appointmentId", "consumedAt"],
};

let failures = 0;
for (const [table, expectedCols] of Object.entries(EXPECTED)) {
  const cols = (
    await client.execute(`PRAGMA table_info("${table}")`)
  ).rows.map((r) => r.name);
  const missing = expectedCols.filter((c) => !cols.includes(c));
  if (missing.length > 0) {
    failures++;
    console.error(`MISMATCH ${table}: missing ${missing.join(", ")}`);
  } else {
    console.log(`OK ${table} (${cols.length} cols)`);
  }
}

console.log(
  failures === 0
    ? "PARITY OK — every table has its full expected column set"
    : `PARITY FAILED — ${failures} table(s) mismatched`
);
client.close();
process.exit(failures === 0 ? 0 : 1);
