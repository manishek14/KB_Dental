/**
 * Drizzle schema — 1:1 mirror of the SQLite database the app has been using
 * (previously defined by prisma/schema.prisma).
 *
 * Task 0 (Prisma → Drizzle): this file is now the single source of truth for
 * the Next.js app's data layer. Column names, table names, defaults and
 * indexes mirror the LIVE database exactly, so the hand-authored baseline
 * migration (drizzle/0000_baseline.sql) is a no-op on any existing store and
 * future migrations are additive only.
 *
 * Storage-format notes (verified empirically against real Prisma-written
 * rows):
 *   - Prisma/SQLite stores DateTime as INTEGER milliseconds since the epoch
 *     (e.g. 1798432577107). The Drizzle mirror therefore uses
 *     `integer(..., { mode: 'timestamp_ms' })` — same bytes in, same bytes
 *     out, so existing rows read back identically.
 *   - Prisma/SQLite stores Boolean as INTEGER 0/1 — mirrored with
 *     `integer(..., { mode: 'boolean' })`.
 *   - Prisma ids are cuid strings — `createId()` (src/lib/cuid.ts) generates
 *     the same shape without a native dependency.
 *   - Prisma's client-side @default(now()) / @updatedAt never let the SQL
 *     CURRENT_TIMESTAMP default fire; $defaultFn/$onUpdateFn replicate that
 *     (values are always supplied by the client).
 */
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { createId } from "@/lib/cuid";

const nowMs = () => new Date();

const idColumn = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());

const createdAt = () =>
  integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(nowMs);

const updatedAt = () =>
  integer("updatedAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(nowMs)
    .$onUpdateFn(nowMs);

// ---------------------------------------------------------------------------
// Legacy demo models (kept for schema parity — the live DB still has these
// tables; dropping them would be a destructive change and is not part of
// Task 0).
// ---------------------------------------------------------------------------

export const user = sqliteTable(
  "User",
  {
    id: idColumn(),
    email: text("email").notNull(),
    name: text("name"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("User_email_key").on(t.email)],
);

export const post = sqliteTable("Post", {
  id: idColumn(),
  title: text("title").notNull(),
  content: text("content"),
  published: integer("published", { mode: "boolean" }).notNull().default(false),
  authorId: text("authorId").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Patient panel (Banafsheh) — demo seeded data
// ---------------------------------------------------------------------------

export const panelPatient = sqliteTable(
  "PanelPatient",
  {
    id: idColumn(),
    fullName: text("fullName").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    nationalId: text("nationalId").notNull(),
    birthDate: text("birthDate").notNull(),
    loyaltyPoints: integer("loyaltyPoints").notNull().default(0),
    // Orchard account that OWNS this record (P1 audit). Nullable = legacy
    // row not yet claimed.
    orchardUserId: text("orchardUserId"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("PanelPatient_orchardUserId_key").on(t.orchardUserId)],
);

export const panelAppointment = sqliteTable(
  "PanelAppointment",
  {
    id: idColumn(),
    patientId: text("patientId")
      .notNull()
      .references(() => panelPatient.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    service: text("service").notNull(),
    doctor: text("doctor").notNull(),
    startAt: integer("startAt", { mode: "timestamp_ms" }).notNull(),
    durationMin: integer("durationMin").notNull().default(30),
    price: integer("price"),
    // confirmed | pending_payment | completed | cancelled
    status: text("status").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("PanelAppointment_code_key").on(t.code),
    index("PanelAppointment_patientId_startAt_idx").on(t.patientId, t.startAt),
  ],
);

export const panelInvoice = sqliteTable(
  "PanelInvoice",
  {
    id: idColumn(),
    patientId: text("patientId")
      .notNull()
      .references(() => panelPatient.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    title: text("title").notNull(),
    amount: integer("amount").notNull(),
    dueAt: integer("dueAt", { mode: "timestamp_ms" }),
    paidAt: integer("paidAt", { mode: "timestamp_ms" }),
    // unpaid | paid
    status: text("status").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("PanelInvoice_patientId_status_idx").on(t.patientId, t.status)],
);

export const panelMessage = sqliteTable(
  "PanelMessage",
  {
    id: idColumn(),
    patientId: text("patientId")
      .notNull()
      .references(() => panelPatient.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    sender: text("sender").notNull(),
    isRead: integer("isRead", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("PanelMessage_patientId_isRead_idx").on(t.patientId, t.isRead)],
);

export const panelTreatmentSession = sqliteTable(
  "PanelTreatmentSession",
  {
    id: idColumn(),
    patientId: text("patientId")
      .notNull()
      .references(() => panelPatient.id, { onDelete: "cascade" }),
    planTitle: text("planTitle").notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    // done | upcoming | planned
    status: text("status").notNull(),
    startAt: integer("startAt", { mode: "timestamp_ms" }),
    note: text("note"),
  },
  (t) => [
    index("PanelTreatmentSession_patientId_number_idx").on(
      t.patientId,
      t.number,
    ),
  ],
);

export const panelSettings = sqliteTable(
  "PanelSettings",
  {
    id: idColumn(),
    patientId: text("patientId")
      .notNull()
      .references(() => panelPatient.id, { onDelete: "cascade" }),
    smsReminder: integer("smsReminder", { mode: "boolean" })
      .notNull()
      .default(true),
    emailNotices: integer("emailNotices", { mode: "boolean" })
      .notNull()
      .default(false),
    darkMode: integer("darkMode", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [uniqueIndex("PanelSettings_patientId_key").on(t.patientId)],
);

// ---------------------------------------------------------------------------
// Orchard-style content items (Banafsheh.Clinic module types).
// Trilingual fields follow the site locales: fa / en / ar.
// ---------------------------------------------------------------------------

export const contentService = sqliteTable(
  "ContentService",
  {
    id: idColumn(),
    slug: text("slug").notNull(),
    titleFa: text("titleFa").notNull(),
    titleEn: text("titleEn").notNull(),
    titleAr: text("titleAr").notNull(),
    descFa: text("descFa").notNull(),
    descEn: text("descEn").notNull(),
    descAr: text("descAr").notNull(),
    // lucide icon name (whitelisted)
    icon: text("icon").notNull().default("Sparkles"),
    durationMin: integer("durationMin"),
    order: integer("order").notNull().default(0),
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ContentService_slug_key").on(t.slug)],
);

export const contentDoctor = sqliteTable(
  "ContentDoctor",
  {
    id: idColumn(),
    slug: text("slug").notNull(),
    nameFa: text("nameFa").notNull(),
    nameEn: text("nameEn").notNull(),
    nameAr: text("nameAr").notNull(),
    specialtyFa: text("specialtyFa").notNull(),
    specialtyEn: text("specialtyEn").notNull(),
    specialtyAr: text("specialtyAr").notNull(),
    bioFa: text("bioFa").notNull(),
    bioEn: text("bioEn").notNull(),
    bioAr: text("bioAr").notNull(),
    image: text("image").notNull().default("/images/doctor-1.png"),
    order: integer("order").notNull().default(0),
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ContentDoctor_slug_key").on(t.slug)],
);

export const contentArticle = sqliteTable(
  "ContentArticle",
  {
    id: idColumn(),
    slug: text("slug").notNull(),
    titleFa: text("titleFa").notNull(),
    titleEn: text("titleEn").notNull(),
    titleAr: text("titleAr").notNull(),
    excerptFa: text("excerptFa").notNull(),
    excerptEn: text("excerptEn").notNull(),
    excerptAr: text("excerptAr").notNull(),
    bodyFa: text("bodyFa").notNull(),
    bodyEn: text("bodyEn").notNull(),
    bodyAr: text("bodyAr").notNull(),
    // events | equipment | health | tips
    categoryKey: text("categoryKey").notNull().default("events"),
    image: text("image").notNull().default("/images/news-1.png"),
    // Owner round §6 — ordered media gallery (WordPress-like). JSON array of
    // uploaded media URLs; the FIRST entry is the cover/primary image.
    imagesJson: text("imagesJson"),
    // Phase 19 §12.2 — admin-controlled featured flag.
    isFeatured: integer("isFeatured", { mode: "boolean" }).notNull().default(false),
    publishedAt: integer("publishedAt", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(nowMs),
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ContentArticle_slug_key").on(t.slug)],
);

/// Owner round §6 — site media library.
export const mediaAsset = sqliteTable(
  "MediaAsset",
  {
    id: idColumn(),
    // Stored filename on disk (uuid + extension) — never user-controlled.
    filename: text("filename").notNull(),
    // Public URL served through /api/media/<filename>.
    url: text("url").notNull(),
    mimeType: text("mimeType").notNull(),
    sizeBytes: integer("sizeBytes").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("MediaAsset_filename_key").on(t.filename),
    index("MediaAsset_createdAt_idx").on(t.createdAt),
  ],
);

/// Owner round 7 §7 — portfolio samples (before/after stills + video mode).
export const contentGallery = sqliteTable("ContentGallery", {
  id: idColumn(),
  titleFa: text("titleFa").notNull(),
  titleEn: text("titleEn").notNull(),
  titleAr: text("titleAr").notNull(),
  descFa: text("descFa").notNull(),
  descEn: text("descEn").notNull(),
  descAr: text("descAr").notNull(),
  // cosmetic | orthodontics | implant | restorative | clinic
  categoryKey: text("categoryKey").notNull().default("cosmetic"),
  // `image` stays the AFTER/cover mirror for existing card readers.
  image: text("image").notNull().default("/images/case-after-1.png"),
  beforeImage: text("beforeImage").notNull().default(""),
  afterImage: text("afterImage").notNull().default(""),
  isVideo: integer("isVideo", { mode: "boolean" }).notNull().default(false),
  videoUrl: text("videoUrl").notNull().default(""),
  order: integer("order").notNull().default(0),
  published: integer("published", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// Submissions of the public contact form — admin inbox
export const contactMessage = sqliteTable(
  "ContactMessage",
  {
    id: idColumn(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    isRead: integer("isRead", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("ContactMessage_isRead_createdAt_idx").on(t.isRead, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Banafsheh.Identity — patient accounts, OTP codes and sessions.
// ---------------------------------------------------------------------------

export const patientAccount = sqliteTable(
  "PatientAccount",
  {
    id: idColumn(),
    fullName: text("fullName").notNull(),
    // normalized Iranian mobile: 09xxxxxxxxx
    phone: text("phone").notNull(),
    email: text("email"),
    // pbkdf2 via node:crypto; null = OTP-only account
    passwordHash: text("passwordHash"),
    mobileVerified: integer("mobileVerified", { mode: "boolean" })
      .notNull()
      .default(false),
    locale: text("locale").notNull().default("fa"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("PatientAccount_phone_key").on(t.phone),
    uniqueIndex("PatientAccount_email_key").on(t.email),
  ],
);

export const authOtpCode = sqliteTable(
  "AuthOtpCode",
  {
    id: idColumn(),
    accountId: text("accountId")
      .notNull()
      .references(() => patientAccount.id, { onDelete: "cascade" }),
    // login | register
    purpose: text("purpose").notNull(),
    // 6-digit numeric code
    code: text("code").notNull(),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
    consumedAt: integer("consumedAt", { mode: "timestamp_ms" }),
    attempts: integer("attempts").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("AuthOtpCode_accountId_purpose_createdAt_idx").on(
      t.accountId,
      t.purpose,
      t.createdAt,
    ),
  ],
);

export const authSession = sqliteTable(
  "AuthSession",
  {
    id: idColumn(),
    token: text("token").notNull(),
    accountId: text("accountId")
      .notNull()
      .references(() => patientAccount.id, { onDelete: "cascade" }),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("AuthSession_token_key").on(t.token),
    index("AuthSession_accountId_expiresAt_idx").on(t.accountId, t.expiresAt),
  ],
);

/// Newsletter subscriber (§7E): idempotent — email unique, re-subscribing
/// re-activates an existing row.
export const newsletterSubscriber = sqliteTable(
  "NewsletterSubscriber",
  {
    id: idColumn(),
    email: text("email").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    source: text("source").notNull().default("footer"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("NewsletterSubscriber_email_key").on(t.email)],
);

// ---------------------------------------------------------------------------
// Owner round §8 — admin Hero Slider CMS. Slides come from the admin panel
// (media-library image + trilingual copy + CTA/text toggles); the home hero
// reads published rows and falls back to the i18n copy when the store is
// empty, so the home page is NEVER blank.
// ---------------------------------------------------------------------------

export const heroSlide = sqliteTable("HeroSlide", {
  id: idColumn(),
  // Landscape media-library URL (server-side dimension-checked 16:9).
  image: text("image").notNull(),
  imageAlt: text("imageAlt").notNull().default(""),
  titleStartFa: text("titleStartFa").notNull(),
  titleStartEn: text("titleStartEn").notNull(),
  titleStartAr: text("titleStartAr").notNull(),
  titleHighlightFa: text("titleHighlightFa").notNull().default(""),
  titleHighlightEn: text("titleHighlightEn").notNull().default(""),
  titleHighlightAr: text("titleHighlightAr").notNull().default(""),
  subtitleFa: text("subtitleFa").notNull().default(""),
  subtitleEn: text("subtitleEn").notNull().default(""),
  subtitleAr: text("subtitleAr").notNull().default(""),
  // «رزرو نوبت» + «مشاهده خدمات» CTAs — default ON.
  ctaVisible: integer("ctaVisible", { mode: "boolean" }).notNull().default(true),
  // Overlay copy block — default ON; OFF hides it without an empty box.
  textVisible: integer("textVisible", { mode: "boolean" }).notNull().default(true),
  sort: integer("sort").notNull().default(0),
  published: integer("published", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Owner round §4 — patient reviews gated on completed clinic visits.
// ---------------------------------------------------------------------------

export const patientReview = sqliteTable(
  "PatientReview",
  {
    id: idColumn(),
    // Normalized Iranian mobile (09xxxxxxxxx).
    phone: text("phone").notNull(),
    // Display name chosen by the patient (3..80 chars after trim).
    patientName: text("patientName").notNull(),
    // 1..5 stars
    rating: integer("rating").notNull(),
    // Review text, 10..1000 chars after trim.
    comment: text("comment").notNull(),
    // pending | published | rejected — public slider reads ONLY "published".
    status: text("status").notNull().default("pending"),
    // self | token
    source: text("source").notNull().default("self"),
    // Plain string id (no FK) so review history survives appointment cleanup.
    appointmentId: text("appointmentId"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("PatientReview_status_createdAt_idx").on(t.status, t.createdAt),
    index("PatientReview_phone_status_idx").on(t.phone, t.status),
  ],
);

/// Single-use ledger for tokenized review links. `tokenHash` is sha256 hex
/// of the RAW token; the unique constraint enforces single-use.
export const reviewTokenUse = sqliteTable(
  "ReviewTokenUse",
  {
    id: idColumn(),
    tokenHash: text("tokenHash").notNull(),
    appointmentId: text("appointmentId").notNull(),
    consumedAt: integer("consumedAt", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(nowMs),
  },
  (t) => [uniqueIndex("ReviewTokenUse_tokenHash_key").on(t.tokenHash)],
);
