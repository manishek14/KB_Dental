#!/usr/bin/env node
/**
 * One-way content migration: Prisma (legacy Next.js local DB) -> Orchard.
 *
 * Audit §3 made Orchard the single source of truth for clinic services and
 * doctors. Existing deployments may still hold clinic content in the legacy
 * Prisma tables (ContentService / ContentDoctor). This script copies those
 * rows into Orchard through the Clinic API using the service account.
 *
 * SAFETY RULES (P0 remediation):
 *  - READ-ONLY on Prisma: the legacy tables are never modified or deleted.
 *  - IDEMPOTENT by a STABLE id: every Orchard item stores the legacy record's
 *    `slug` as `LegacySourceId`; re-runs detect already-migrated records by
 *    that id (title matching is only a legacy fallback and is reported).
 *  - NO SILENT FREE SERVICES: the legacy ContentService model has NO price
 *    column, so real prices must be supplied via --price-map (JSON
 *    { "<slug>": <positive number> } in TOMAN). A service without a real
 *    price is NOT created — it is reported as needsMapping and the script
 *    exits non-zero so it cannot publish a fabricated free service.
 *  - DOCTOR ACCOUNT MAPPING: LinkedUserId is never guessed. Provide
 *    --doctor-user-map (JSON { "<slug>": "<orchardUserId>" }); every mapped
 *    id is validated against GET /api/clinic/admin/users/linkable. Doctors
 *    without a mapping are created WITHOUT a linked account (clearly
 *    non-bookable in the booking flow) and reported.
 *  - FAIL LOUDLY: every record failure is collected and printed in the final
 *    report. Exit codes: 0 = clean; 1 = at least one record FAILED;
 *    2 = at least one record NEEDS MAPPING (missing price). Dry-run writes
 *    nothing and reports created/skipped/failed/needsMapping in full.
 *
 * Usage:
 *   1. Orchard must be running and ORCHARD_ADMIN_IDENTIFIER /
 *      ORCHARD_ADMIN_PASSWORD / ORCHARD_BASE_URL must be set (see .env.example).
 *   2. DATABASE_URL must point at the legacy database to read from.
 *   3. node scripts/sync-content-to-orchard.mjs [--dry-run]
 *      [--price-map ./migrate/prices.json] [--doctor-user-map ./migrate/doctors.json]
 *
 * Demo data gate: this script creates REAL clinic content. Run it only when
 * the operator confirms the Prisma rows are actual clinic content — never to
 * publish fabricated demo doctors/services.
 */

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { asc } from "drizzle-orm";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { contentDoctor, contentService } from "../src/db/schema";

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
const prisma = drizzle(client); // legacy name kept: "read-only legacy Prisma content" = the ContentService/ContentDoctor tables

const dryRun = process.argv.includes("--dry-run");

function readMapOption(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  const file = process.argv[idx + 1];
  if (!file) {
    console.error(`${flag} requires a JSON file path.`);
    process.exit(1);
  }
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("top level must be an object");
    }
    return parsed;
  } catch (error) {
    console.error(`${flag}: cannot read mapping file "${file}": ${error.message}`);
    process.exit(1);
  }
}

const priceMap = readMapOption("--price-map");
const doctorUserMap = readMapOption("--doctor-user-map");

const ORCHARD_BASE = process.env.ORCHARD_BASE_URL ?? "http://127.0.0.1:3005/orchard";
const IDENTIFIER = process.env.ORCHARD_ADMIN_IDENTIFIER ?? "";
const PASSWORD = process.env.ORCHARD_ADMIN_PASSWORD ?? "";

if (!IDENTIFIER || !PASSWORD) {
  console.error("ORCHARD_ADMIN_IDENTIFIER / ORCHARD_ADMIN_PASSWORD are required.");
  process.exit(1);
}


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

/** A real price must be a positive finite number — 0 means "unknown/free" and is rejected. */
function resolveRealPrice(source, map, slug) {
  const mapped = map?.[slug];
  const candidate = mapped ?? source.price; // legacy rows have NO price column; mapped wins
  if (typeof candidate !== "number" || !Number.isFinite(candidate)) {
    return { ok: false, reason: "no_real_price" };
  }
  if (candidate <= 0) {
    return { ok: false, reason: "non_positive_price" };
  }
  return { ok: true, price: candidate };
}

async function fetchLinkableUserIds(token) {
  const { status, data } = await orchardJson(token, "/api/clinic/admin/users/linkable");
  if (status !== 200 || !Array.isArray(data)) {
    throw new Error(
      `Cannot read linkable users (HTTP ${status}) — the service account needs ManageClinic.`
    );
  }
  return new Set(data.map((u) => String(u.userId)));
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

  const linkableUserIds = await fetchLinkableUserIds(token);

  const services = await prisma.select().from(contentService).orderBy(asc(contentService.order));
  const doctors = await prisma.select().from(contentDoctor).orderBy(asc(contentDoctor.order));

  console.log(`Legacy Prisma content (read-only): ${services.length} services, ${doctors.length} doctors.`);
  console.log(`Orchard content: ${existingServices.length} services, ${existingDoctors.length} doctors.`);
  console.log(`Linkable Orchard accounts: ${linkableUserIds.size}.`);
  if (priceMap) console.log(`Price map provided with ${Object.keys(priceMap).length} entries.`);
  if (doctorUserMap) console.log(`Doctor user map provided with ${Object.keys(doctorUserMap).length} entries.`);
  if (dryRun) console.log("DRY RUN — nothing will be created.\n");

  const report = { created: [], skipped: [], failed: [], needsMapping: [] };

  // Orchard items indexed by the stable LegacySourceId (slug) written by this script.
  const orchardServiceBySourceId = new Map(
    (existingServices ?? []).filter((s) => s.legacySourceId).map((s) => [s.legacySourceId, s])
  );
  const orchardServiceByTitle = new Map(
    (existingServices ?? []).map((s) => [s.titleFa || s.title, s])
  );
  const orchardDoctorBySourceId = new Map(
    (existingDoctors ?? []).filter((d) => d.legacySourceId).map((d) => [d.legacySourceId, d])
  );
  const orchardDoctorByTitle = new Map(
    (existingDoctors ?? []).map((d) => [d.nameFa || d.fullName, d])
  );

  // ------------------------- Services -------------------------
  for (const service of services) {
    const label = `service "${service.titleFa}" (${service.slug})`;
    const existing = orchardServiceBySourceId.get(service.slug);
    if (existing) {
      report.skipped.push(`${label} — already migrated (LegacySourceId match: ${existing.contentItemId})`);
      console.log(`= ${label}: already migrated, skipped.`);
      continue;
    }

    const price = resolveRealPrice(service, priceMap, service.slug);
    if (!price.ok) {
      const reason =
        price.reason === "non_positive_price"
          ? "mapped price is 0/negative — a fabricated FREE service is not allowed"
          : "legacy model has no price column and no --price-map entry exists";
      report.needsMapping.push(`${label} — ${reason}`);
      console.log(`? ${label}: NEEDS MAPPING (${reason}).`);
      continue;
    }

    const titleMatch = orchardServiceByTitle.get(service.titleFa);
    if (titleMatch) {
      report.skipped.push(
        `${label} — matched by Persian title to an existing Orchard item without LegacySourceId (${titleMatch.contentItemId}); review manually`
      );
      console.log(`~ ${label}: title-matched a legacy Orchard item, skipped (no LegacySourceId on it).`);
      continue;
    }

    const payload = {
      Title: service.titleFa,
      DurationMinutes: service.durationMin ?? 0,
      Price: price.price,
      ShortDescription: service.descFa ?? "",
      Icon: service.icon || "Sparkles",
      TitleEn: service.titleEn ?? "",
      TitleAr: service.titleAr ?? "",
      ShortDescriptionEn: service.descEn ?? "",
      ShortDescriptionAr: service.descAr ?? "",
      Order: service.order ?? 0,
      Published: Boolean(service.published),
      LegacySourceId: service.slug,
    };
    if (dryRun) {
      report.created.push(`${label} — (dry) would create with price ${price.price}`);
      console.log(`+ (dry) ${label}: would create (price ${price.price}).`);
      continue;
    }

    const { status, data } = await orchardJson(token, "/api/clinic/services", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (status === 200) {
      report.created.push(`${label} — created ${data?.contentItemId}`);
      console.log(`+ ${label}: created (${data?.contentItemId}).`);
    } else {
      report.failed.push(`${label} — HTTP ${status}: ${JSON.stringify(data ?? null)}`);
      console.error(`! ${label}: create FAILED (HTTP ${status}).`);
    }
  }

  // ------------------------- Doctors -------------------------
  for (const doctor of doctors) {
    const label = `doctor "${doctor.nameFa}" (${doctor.slug})`;
    const existing = orchardDoctorBySourceId.get(doctor.slug);
    if (existing) {
      report.skipped.push(`${label} — already migrated (LegacySourceId match: ${existing.contentItemId})`);
      console.log(`= ${label}: already migrated, skipped.`);
      continue;
    }

    const titleMatch = orchardDoctorByTitle.get(doctor.nameFa);
    if (titleMatch) {
      report.skipped.push(
        `${label} — matched by Persian name to an existing Orchard item without LegacySourceId (${titleMatch.contentItemId}); review manually`
      );
      console.log(`~ ${label}: title-matched a legacy Orchard item, skipped (no LegacySourceId on it).`);
      continue;
    }

    let linkedUserId = null;
    const mappedId = doctorUserMap?.[doctor.slug];
    if (mappedId) {
      if (!linkableUserIds.has(String(mappedId))) {
        report.failed.push(
          `${label} — --doctor-user-map entry "${mappedId}" is not a real Orchard account (validated against /api/clinic/admin/users/linkable)`
        );
        console.error(`! ${label}: mapped account id not found in Orchard — FAILED.`);
        continue;
      }
      linkedUserId = String(mappedId);
    } else {
      console.log(`? ${label}: no account mapping — will be created WITHOUT a linked account (non-bookable).`);
    }

    const payload = {
      FullName: doctor.nameFa,
      LinkedUserId: linkedUserId ?? "",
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
      LegacySourceId: doctor.slug,
    };
    if (dryRun) {
      report.created.push(
        `${label} — (dry) would create ${linkedUserId ? `linked to ${linkedUserId}` : "WITHOUT linked account (non-bookable)"}`
      );
      console.log(`+ (dry) ${label}: would create.`);
      continue;
    }

    const { status, data } = await orchardJson(token, "/api/clinic/doctors", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (status === 200) {
      report.created.push(
        `${label} — created ${data?.contentItemId} ${linkedUserId ? `(linked to ${linkedUserId})` : "(no linked account — non-bookable)"}`
      );
      console.log(`+ ${label}: created (${data?.contentItemId}).`);
    } else {
      report.failed.push(`${label} — HTTP ${status}: ${JSON.stringify(data ?? null)}`);
      console.error(`! ${label}: create FAILED (HTTP ${status}).`);
    }
  }

  // ------------------------- Final report -------------------------
  console.log("\n================ MIGRATION REPORT ================");
  console.log(`created:     ${report.created.length}`);
  console.log(`skipped:     ${report.skipped.length}`);
  console.log(`failed:      ${report.failed.length}`);
  console.log(`needsMapping:${report.needsMapping.length}`);
  if (dryRun) console.log("(dry run — no data was written)");
  for (const line of report.created) console.log(`  + ${line}`);
  for (const line of report.skipped) console.log(`  = ${line}`);
  for (const line of report.needsMapping) console.log(`  ? ${line}`);
  for (const line of report.failed) console.log(`  ! ${line}`);
  console.log("Prisma legacy tables were left untouched (read-only migration).");
  console.log("==================================================");

  if (report.failed.length > 0) {
    console.error(`FAILED records present: ${report.failed.length} — exit code 1.`);
    process.exitCode = 1;
  } else if (report.needsMapping.length > 0) {
    console.error(
      "Records need operator input (real prices / account mappings) — exit code 2. " +
        "Provide --price-map / --doctor-user-map and re-run."
    );
    process.exitCode = 2;
  }
}

main()
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => client.close());
