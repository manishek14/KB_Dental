import { z } from "zod";
import { db } from "@/lib/db";

/**
 * Registry of Orchard-style content entities exposed through the admin API.
 * Each entry maps a URL entity name to its Prisma delegate and the Zod
 * schemas used for create / update payloads.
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

const serviceCreateSchema = z.object({
  slug: slugSchema,
  titleFa: z.string().min(1),
  titleEn: z.string().min(1),
  titleAr: z.string().min(1),
  descFa: z.string().min(1),
  descEn: z.string().min(1),
  descAr: z.string().min(1),
  icon: z.string().min(1).max(40).default("Sparkles"),
  durationMin: z.coerce.number().int().positive().max(600).nullable().optional(),
  order: orderField.default(0),
  published: publishedField.default(true),
});

const doctorCreateSchema = z.object({
  slug: slugSchema,
  nameFa: z.string().min(1),
  nameEn: z.string().min(1),
  nameAr: z.string().min(1),
  specialtyFa: z.string().min(1),
  specialtyEn: z.string().min(1),
  specialtyAr: z.string().min(1),
  bioFa: z.string().min(1),
  bioEn: z.string().min(1),
  bioAr: z.string().min(1),
  image: z.string().min(1).max(200),
  order: orderField.default(0),
  published: publishedField.default(true),
});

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
  image: z.string().min(1).max(200),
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
  categoryKey: z.enum(["cosmetic", "orthodontics", "implant", "restorative"]),
  image: z.string().min(1).max(200),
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
  services: {
    delegate: db.contentService as unknown as Delegate,
    create: serviceCreateSchema,
    update: serviceCreateSchema.partial(),
  },
  doctors: {
    delegate: db.contentDoctor as unknown as Delegate,
    create: doctorCreateSchema,
    update: doctorCreateSchema.partial(),
  },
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
