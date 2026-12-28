import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  contentArticle,
  contentGallery,
  contactMessage,
} from "@/db/schema";

/**
 * Registry of Orchard-style content entities exposed through the admin API.
 * Each entry maps a URL entity name to its Drizzle CRUD handlers and the
 * Zod schemas used for create / update payloads.
 *
 * P1 (single source of truth): "services" and "doctors" are DELIBERATELY
 * absent — clinic services and doctors live ONLY in Orchard and are managed
 * through the Orchard-backed /api/admin/clinic/{services,doctors} proxy
 * routes. This registry must never become a parallel data source for them
 * (the old ContentService/ContentDoctor tables are legacy read-only data
 * kept for the one-way migration script). News, gallery and contact
 * messages stay managed here per the current architecture.
 *
 * Task 0 (Prisma → Drizzle): the old Prisma "delegate" shape was replaced
 * with explicit per-entity handlers — same call contract as before
 * (create(data) / update(id, data) / delete(id)), same 201/500 semantics in
 * the routes. Slug uniqueness violations surface as SQLITE_CONSTRAINT and
 * still answer 500 "Create failed (duplicate slug?)".
 */

const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const orderField = z.coerce.number().int().min(0).max(999);
const publishedField = z.boolean();

/**
 * Owner round §6 — ordered media gallery (WordPress-like). The editor
 * persists the ordered uploaded-image list as a JSON string (SQLite has no
 * list primitives). First entry = cover and stays mirrored into `image` by
 * the editor. Server-side shape check keeps junk out of the DB.
 */
const imagesJsonField = z
  .string()
  .max(8000)
  .refine(
    (value) => {
      try {
        const parsed: unknown = JSON.parse(value);
        return (
          Array.isArray(parsed) &&
          parsed.length <= 16 &&
          parsed.every((item) => typeof item === "string" && item.length > 0)
        );
      } catch {
        return false;
      }
    },
    "imagesJson must be a JSON array of at most 16 URL strings"
  );

const articleCreateSchema = z.object({
  slug: slugSchema,
  titleFa: z.string().min(1),
  titleEn: z.string().min(1),
  titleAr: z.string().min(1),
  excerptFa: z.string().min(1),
  excerptEn: z.string().min(1),
  excerptAr: z.string().min(1),
  bodyFa: z.string().min(1),
  bodyEn: z.string().min(1),
  bodyAr: z.string().min(1),
  categoryKey: z.enum(["events", "equipment", "health", "tips"]),
  image: z.string().min(1).max(300),
  imagesJson: imagesJsonField.optional(),
  // Phase 19 §12.3 — admin-controlled featured flag (backward compatible).
  isFeatured: z.boolean().default(false),
  publishedAt: z.coerce.date().optional(),
  published: publishedField.default(true),
});

const galleryCreateSchema = z.object({
  titleFa: z.string().min(1),
  titleEn: z.string().min(1),
  titleAr: z.string().min(1),
  descFa: z.string().min(1),
  descEn: z.string().min(1),
  descAr: z.string().min(1),
  categoryKey: z.enum(["cosmetic", "orthodontics", "implant", "restorative", "clinic"]),
  image: z.string().min(1).max(200),
  // Owner round 7 §7 — portfolio sample media modes. The EDITOR enforces
  // the exact contract (still = two images; video = videoUrl); the server
  // keeps shape checks so junk can never reach the DB columns.
  beforeImage: z.string().max(200).default(""),
  afterImage: z.string().max(200).default(""),
  isVideo: publishedField.default(false),
  videoUrl: z.string().max(400).default(""),
  order: orderField.default(0),
  published: publishedField.default(true),
});

const messageUpdateSchema = z.object({
  isRead: z.boolean(),
});

/** Drizzle-backed CRUD surface (was: Prisma delegate). */
export type EntityHandlers = {
  create(data: Record<string, unknown>): Promise<Record<string, unknown>>;
  update(id: string, data: Record<string, unknown>): Promise<Record<string, unknown>>;
  delete(id: string): Promise<void>;
};

type AdminEntityConfig = {
  handlers: EntityHandlers;
  create: z.ZodType | null;
  update: z.ZodType;
};

/**
 * Shared update guard: a PATCH payload may only touch whitelisted columns
 * (the routes feed zod-partial data, but the defense is server-side).
 * Returns the validated plain object for `.set()`.
 */
function patchData(
  table: object,
  data: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (Object.prototype.hasOwnProperty.call(table, key)) out[key] = value;
  }
  return out;
}

export const adminEntities = {
  news: {
    handlers: {
      async create(data) {
        const [row] = await db
          .insert(contentArticle)
          .values(data as typeof contentArticle.$inferInsert)
          .returning()
          .all();
        return row;
      },
      async update(id, data) {
        const [row] = await db
          .update(contentArticle)
          .set(patchData(contentArticle, data))
          .where(eq(contentArticle.id, id))
          .returning()
          .all();
        if (!row) throw new Error("NEWS_ROW_NOT_FOUND");
        return row;
      },
      async delete(id) {
        await db.delete(contentArticle).where(eq(contentArticle.id, id));
      },
    } satisfies EntityHandlers,
    create: articleCreateSchema,
    update: articleCreateSchema.partial(),
  },
  gallery: {
    handlers: {
      async create(data) {
        const [row] = await db
          .insert(contentGallery)
          .values(data as typeof contentGallery.$inferInsert)
          .returning()
          .all();
        return row;
      },
      async update(id, data) {
        const [row] = await db
          .update(contentGallery)
          .set(patchData(contentGallery, data))
          .where(eq(contentGallery.id, id))
          .returning()
          .all();
        if (!row) throw new Error("GALLERY_ROW_NOT_FOUND");
        return row;
      },
      async delete(id) {
        await db.delete(contentGallery).where(eq(contentGallery.id, id));
      },
    } satisfies EntityHandlers,
    create: galleryCreateSchema,
    update: galleryCreateSchema.partial(),
  },
  messages: {
    handlers: {
      async create() {
        // Contact messages are public-form submissions only — never created
        // through the admin API (create route answers 404 for this entity).
        throw new Error("MESSAGES_NOT_CREATABLE");
      },
      async update(id, data) {
        const [row] = await db
          .update(contactMessage)
          .set(patchData(contactMessage, data))
          .where(eq(contactMessage.id, id))
          .returning()
          .all();
        if (!row) throw new Error("MESSAGE_ROW_NOT_FOUND");
        return row;
      },
      async delete(id) {
        await db.delete(contactMessage).where(eq(contactMessage.id, id));
      },
    } satisfies EntityHandlers,
    create: null,
    update: messageUpdateSchema,
  },
} satisfies Record<string, AdminEntityConfig>;

export type AdminEntityName = keyof typeof adminEntities;

export function getAdminEntity(name: string): AdminEntityConfig | undefined {
  return (adminEntities as Record<string, AdminEntityConfig | undefined>)[name];
}
