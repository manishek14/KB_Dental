#!/usr/bin/env node
/**
 * One-way content migration: Prisma (legacy Next.js local DB) -> Orchard.
 *
 * Audit §3 made Orchard the single source of truth for clinic services and
 * doctors. Existing deployments may still hold clinic content in the legacy
 * Prisma tables (ContentService / ContentDoctor). This script copies those
 * rows into Orchard through the public Clinic API using the service account —
 * it NEVER deletes anything: Prisma tables are left untouched and Orchard
 * items that already exist (matched by trilingual Persian title) are skipped,
 * so the script is idempotent and safe to re-run.
 *
 * Usage:
 *   1. Orchard must be running and ORCHARD_ADMIN_IDENTIFIER /
 *      ORCHARD_ADMIN_PASSWORD / ORCHARD_BASE_URL must be set (see .env.example).
 *   2. DATABASE_URL must point at the legacy database to read from.
 *   3. node scripts/sync-content-to-orchard.mjs [--dry-run]
 *
 * Demo data gate: this script creates REAL clinic content. Run it only when
 * the operator confirms the Prisma rows are actual clinic content — never to
 * publish fabricated demo doctors/services.
 */

import { PrismaClient } from "@prisma/client";

const dryRun = process.argv.includes("--dry-run");

const ORCHARD_BASE = process.env.ORCHARD_BASE_URL ?? "http://127.0.0.1:3005/orchard";
const IDENTIFIER = process.env.ORCHARD_ADMIN_IDENTIFIER ?? "";
const PASSWORD = process.env.ORCHARD_ADMIN_PASSWORD ?? "";

if (!IDENTIFIER || !PASSWORD) {
  console.error("ORCHARD_ADMIN_IDENTIFIER / ORCHARD_ADMIN_PASSWORD are required.");
  process.exit(1);
}

const prisma = new PrismaClient();

async function orchardLogin() {
  const res = await fetch(`${ORCHARD_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: IDENTIFIER, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Orchard login failed: HTTP ${res.status}`);
  const data = await res.json();
  if (!data?.tokens?.accessToken) throw new Error("Orchard login returned no token");
  return data.tokens.accessToken;
}

async function orchardJson(token, path, options = {}) {
  const res = await fetch(`${ORCHARD_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });
  const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
  const data = isJson ? await res.json().catch(() => null) : null;
  return { status: res.status, data };
}

async function main() {
  const token = await orchardLogin();

  const { status: ping, data: existingServices } = await orchardJson(token, "/api/clinic/admin/services");
  const { status: pingDoctors, data: existingDoctors } = await orchardJson(token, "/api/clinic/admin/doctors");
  if (ping !== 200 || pingDoctors !== 200) {
    throw new Error(
      `Cannot read Orchard admin lists (services HTTP ${ping}, doctors HTTP ${pingDoctors}) — ` +
        "check the service account has ManageClinic permission."
    );
  }

  const services = await prisma.contentService.findMany({ orderBy: { order: "asc" } });
  const doctors = await prisma.contentDoctor.findMany({ orderBy: { order: "asc" } });

  console.log(`Legacy Prisma content: ${services.length} services, ${doctors.length} doctors.`);
  console.log(`Orchard content: ${existingServices.length} services, ${existingDoctors.length} doctors.`);
  if (dryRun) console.log("DRY RUN — nothing will be created.\n");

  let createdServices = 0;
  for (const service of services) {
    const existing = existingServices.find(
      (item) => (item.titleFa || item.title) === service.titleFa
    );
    if (existing) {
      console.log(`= service exists in Orchard, skipped: ${service.titleFa}`);
      continue;
    }
    const payload = {
      Title: service.titleFa,
      DurationMinutes: service.durationMin ?? 0,
      Price: service.price ?? 0,
      ShortDescription: service.descFa ?? "",
      Icon: service.icon || "Sparkles",
      TitleEn: service.titleEn ?? "",
      TitleAr: service.titleAr ?? "",
      ShortDescriptionEn: service.descEn ?? "",
      ShortDescriptionAr: service.descAr ?? "",
      Order: service.order ?? 0,
      Published: Boolean(service.published),
    };
    if (dryRun) {
      console.log(`+ (dry) would create service: ${service.titleFa}`);
      continue;
    }
    const { status, data } = await orchardJson(token, "/api/clinic/services", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (status === 200) {
      createdServices++;
      console.log(`+ created service: ${service.titleFa} (${data?.contentItemId})`);
    } else {
      console.error(`! service create failed (HTTP ${status}): ${service.titleFa}`);
    }
  }

  let createdDoctors = 0;
  for (const doctor of doctors) {
    const existing = existingDoctors.find(
      (item) => (item.nameFa || item.fullName) === doctor.nameFa
    );
    if (existing) {
      console.log(`= doctor exists in Orchard, skipped: ${doctor.nameFa}`);
      continue;
    }
    const payload = {
      FullName: doctor.nameFa,
      // LinkedUserId intentionally NOT copied: the legacy Prisma rows have no
      // Orchard user id. Link accounts in the admin panel afterwards.
      Specialty: doctor.specialtyFa ?? "",
      Bio: doctor.bioFa ?? "",
      PhotoUrl: doctor.image || "",
      FullNameEn: doctor.nameEn ?? "",
      FullNameAr: doctor.nameAr ?? "",
      SpecialtyEn: doctor.specialtyEn ?? "",
      SpecialtyAr: doctor.specialtyAr ?? "",
      BioEn: doctor.bioEn ?? "",
      BioAr: doctor.bioAr ?? "",
      Order: doctor.order ?? 0,
      Published: Boolean(doctor.published),
    };
    if (dryRun) {
      console.log(`+ (dry) would create doctor: ${doctor.nameFa}`);
      continue;
    }
    const { status, data } = await orchardJson(token, "/api/clinic/doctors", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (status === 200) {
      createdDoctors++;
      console.log(`+ created doctor: ${doctor.nameFa} (${data?.contentItemId})`);
    } else {
      console.error(`! doctor create failed (HTTP ${status}): ${doctor.nameFa}`);
    }
  }

  console.log(
    `\nDone. Created ${createdServices} services and ${createdDoctors} doctors on Orchard. ` +
      "Legacy Prisma tables were left untouched (no data deleted)."
  );
}

main()
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
