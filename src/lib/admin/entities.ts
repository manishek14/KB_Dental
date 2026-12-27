import { z } from "zod";
import { db } from "@/lib/db";

/**
 * Registry of Orchard-style content entities exposed through the admin API.
 * Each entry maps a URL entity name to its Prisma delegate and the Zod
 * schemas used for create / update payloads.
 *
 * P1 (single source of truth): "services" and "doctors" are DELIBERATELY
 * absent — clinic services and doctors live ONLY in Orchard and are managed
 * through the Orchard-backed /api/admin/clinic/{services,doctors} proxy
 * routes. This generic Prisma registry must never become a parallel data
 * source for them (the old Prisma ContentService/ContentDoctor rows are
 * legacy read-only data kept for the one-way migration script).
 * News, gallery and contact messages stay Prisma-managed per the current
 * architecture.
 */

type Delegate = {
  create(args: { data: unknown }): Promise<Record<string, unknown>>;
  update(args: {
    where: { id: string };
    data: unknown;
  }): Promise<Record<string, unknown>>;
  delete(args: { where: { id: string } }): Promise<unknown>;
};

const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const orderField = z.coerce.number().int().min(0).max(999);
const publishedField = z.boolean();

/**
 * Owner round §6 — ordered media gallery (WordPress-like). The editor
 * persists the ordered uploaded-image list as a JSON string (Prisma/SQLite
 * has no list primitives). First entry = cover and stays mirrored into
 * `image` by the editor. Server-side shape check keeps junk out of the DB.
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

type AdminEntityConfig = {
  delegate: Delegate;
  create: z.ZodType | null;
  update: z.ZodType;
};

export const adminEntities = {
  news: {
    delegate: db.contentArticle as unknown as Delegate,
    create: articleCreateSchema,
    update: articleCreateSchema.partial(),
  },
  gallery: {
    delegate: db.contentGallery as unknown as Delegate,
    create: galleryCreateSchema,
    update: galleryCreateSchema.partial(),
  },
  messages: {
    delegate: db.contactMessage as unknown as Delegate,
    create: null,
    update: messageUpdateSchema,
  },
} satisfies Record<string, AdminEntityConfig>;

export type AdminEntityName = keyof typeof adminEntities;

export function getAdminEntity(name: string): AdminEntityConfig | undefined {
  return (adminEntities as Record<string, AdminEntityConfig | undefined>)[name];
}
