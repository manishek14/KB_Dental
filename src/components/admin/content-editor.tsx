"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Languages, Loader2, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import type { OrchardLinkableUser } from "@/lib/orchard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IosSwitch } from "@/components/ui/ios-switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { ServiceIcon } from "@/components/shared/service-icon";
import { NewsMediaPicker } from "@/components/admin/news-media-picker";
import { JalaliDateField } from "@/components/forms/jalali-date-field";
import {
  galleryCategoryKeys,
  newsCategoryKeys,
  serviceIconOptions,
} from "@/lib/utils/constants";

export type EditorEntity = "services" | "doctors" | "news" | "gallery";

type LocalizedField = {
  base: string;
  label: string;
  input: "input" | "textarea";
  rows?: number;
};

type EntityConfig = {
  slug?: boolean;
  slugSource?: "title" | "name";
  order?: boolean;
  duration?: boolean;
  price?: boolean;
  icon?: boolean;
  image?: boolean;
  subSpecialty?: boolean;
  experience?: boolean;
  visitPrice?: boolean;
  linkedUser?: boolean;
  category?: readonly string[];
  publishedAt?: boolean;
  featured?: boolean;
  localized: LocalizedField[];
};

const entityConfigs: Record<EditorEntity, EntityConfig> = {
  // Services and doctors live on the ORCHARD backend (audit §3 single source
  // of truth): no slug field — the trilingual title/name IS the identity and
  // the booking form reads the very same items.
  services: {
    order: true,
    duration: true,
    price: true,
    icon: true,
    localized: [
      { base: "title", label: "title", input: "input" },
      { base: "desc", label: "description", input: "textarea", rows: 4 },
    ],
  },
  doctors: {
    order: true,
    image: true,
    subSpecialty: true,
    experience: true,
    visitPrice: true,
    linkedUser: true,
    localized: [
      { base: "name", label: "title", input: "input" },
      { base: "specialty", label: "specialty", input: "input" },
      { base: "bio", label: "bio", input: "textarea", rows: 4 },
    ],
  },
  news: {
    slug: true,
    slugSource: "title",
    image: true,
    category: newsCategoryKeys,
    publishedAt: true,
    featured: true,
    localized: [
      { base: "title", label: "title", input: "input" },
      { base: "excerpt", label: "excerpt", input: "textarea", rows: 3 },
      { base: "body", label: "body", input: "textarea", rows: 8 },
    ],
  },
  gallery: {
    order: true,
    image: true,
    category: galleryCategoryKeys,
    localized: [
      { base: "title", label: "title", input: "input" },
      { base: "desc", label: "description", input: "textarea", rows: 4 },
    ],
  },
};

const langCaps = { fa: "Fa", en: "En", ar: "Ar" } as const;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

const createDefaults: Record<EditorEntity, Record<string, unknown>> = {
  services: {
    titleFa: "",
    titleEn: "",
    titleAr: "",
    descFa: "",
    descEn: "",
    descAr: "",
    icon: "Sparkles",
    durationMin: "",
    price: "",
    order: 0,
    published: true,
  },
  doctors: {
    nameFa: "",
    nameEn: "",
    nameAr: "",
    specialtyFa: "",
    specialtyEn: "",
    specialtyAr: "",
    subSpecialty: "",
    bioFa: "",
    bioEn: "",
    bioAr: "",
    image: "/images/doctor-1.png",
    experienceYears: "",
    pricePerVisit: "",
    linkedUserId: "",
    order: 0,
    published: true,
  },
  news: {
    slug: "",
    titleFa: "",
    titleEn: "",
    titleAr: "",
    excerptFa: "",
    excerptEn: "",
    excerptAr: "",
    bodyFa: "",
    bodyEn: "",
    bodyAr: "",
    categoryKey: "events",
    image: "/images/news-1.png",
    // Owner §6 — ordered media gallery (JSON array of URLs, first = cover);
    // managed by NewsMediaPicker, kept in sync with `image` on save.
    imagesJson: "",
    isFeatured: false,
    publishedAt: "",
    published: true,
  },
  gallery: {
    titleFa: "",
    titleEn: "",
    titleAr: "",
    descFa: "",
    descEn: "",
    descAr: "",
    categoryKey: "cosmetic",
    image: "/images/case-after-1.png",
    // Owner round 7 §7 — still mode (default): exactly TWO images
    // (before/after); video mode carries videoUrl instead.
    beforeImage: "",
    afterImage: "",
    isVideo: false,
    videoUrl: "",
    order: 0,
    published: true,
  },
};

type Values = Record<string, string | number | boolean | null>;

/**
 * Editor datetime-local contract: "YYYY-MM-DDTHH:mm" in the ADMIN USER'S
 * local wall clock (Tehran staff → Tehran time). The previous implementation
 * sliced the UTC ISO string, which shifted every stored publish time by the
 * UTC offset AND re-shifted it again on every subsequent save (each edit
 * round-trip lost 3.5h for Tehran staff). One conversion path:
 * DB ISO (UTC) -> local wall clock here -> local wall clock back to ISO on save.
 */
function isoToLocalInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function normalizeInitial(
  entity: EditorEntity,
  initial: Record<string, unknown>
): Values {
  const values: Record<string, unknown> = { ...createDefaults[entity] };
  for (const [key, value] of Object.entries(initial)) {
    if (
      key === "id" ||
      key === "createdAt" ||
      key === "updatedAt" ||
      value === undefined
    ) {
      continue;
    }
    if (key === "publishedAt" && value) {
      values[key] = isoToLocalInput(value as string);
      continue;
    }
    if (value === null) {
      values[key] = key === "durationMin" ? "" : "";
      continue;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      values[key] = value;
    }
  }
  return values as Values;
}

/**
 * Orchard-style trilingual content editor used by all four content types.
 * "General" fields live in the first card; localized content switches
 * between fa / en / ar tabs.
 *
 * Services and doctors write through the Orchard-backed /api/admin/clinic/*
 * proxy routes (audit §3 single source of truth) so every save is visible in
 * the booking form immediately; news and gallery keep the local Prisma
 * endpoints (panel-owned content).
 */
export function ContentEditor({
  entity,
  mode,
  id,
  initial,
}: {
  entity: EditorEntity;
  mode: "create" | "edit";
  id?: string;
  initial?: Record<string, unknown>;
}) {
  const t = useTranslations("admin.editor");
  const categoryT = useTranslations("pages.gallery.categories");
  const newsCategoryT = useTranslations("pages.news.categories");
  const router = useRouter();
  const locale = useLocale();

  const config = entityConfigs[entity];
  const [values, setValues] = useState<Values>(() =>
    normalizeInitial(entity, initial ?? {})
  );
  const [saving, setSaving] = useState(false);
  const slugTouched = useRef(mode === "edit");

  // Owner §3 — controlled language tab + auto-translate (OpenRouter).
  const [activeLang, setActiveLang] = useState<"fa" | "en" | "ar">("fa");
  // Owner round §2 — inline required-field errors: a field only yells after
  // it has been touched (blur) or emptied, then clears live as soon as it
  // becomes valid; the Save button follows the same dim-until-valid policy.
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const markTouched = (key: string) =>
    setTouchedFields((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  const [translating, setTranslating] = useState(false);

  const setValue = (key: string, value: string | number | boolean | null) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const setLocalized = (
    base: string,
    lang: keyof typeof langCaps,
    value: string
  ) => {
    setValue(`${base}${langCaps[lang]}`, value);
    // Auto-suggest the slug from the English title/name while creating.
    if (
      config.slug &&
      lang === "en" &&
      config.slugSource === base &&
      mode === "create" &&
      !slugTouched.current
    ) {
      setValue("slug", slugify(value));
    }
  };

  const missing = useMemo(() => {
    const required: string[] = [];
    for (const field of config.localized) {
      for (const lang of ["fa", "en", "ar"] as const) {
        required.push(`${field.base}${langCaps[lang]}`);
      }
    }
    if (config.slug) required.push("slug");
    if (config.image) required.push("image");
    // Owner round 7 §7 — the gallery sample needs EXACTLY its mode's media:
    // still mode = both before/after images; video mode = the video itself.
    // Services keep duration/price OPTIONAL (empty → null/0 payload).
    if (entity === "gallery") {
      if (values.isVideo) {
        required.push("videoUrl");
      } else {
        required.push("beforeImage", "afterImage");
      }
    }
    return required.some(
      (key) =>
        typeof values[key] !== "string" ||
        (values[key] as string).trim().length === 0
    );
  }, [config, values, entity]);

  /** Owner round §2 — per-field invalid flag for the inline error under
      each required input (localized text fields + slug). Image validity
      rides on `missing` (the media picker has no blur semantics). */
  const isFieldInvalid = (key: string) =>
    touchedFields[key] === true &&
    (typeof values[key] !== "string" ||
      (values[key] as string).trim().length === 0);

  const isClinicEntity = entity === "services" || entity === "doctors";

  /** Owner round 7 §5a — icon option label by UI locale (falls back to the
      raw name when a translation is missing, never an error). */
  const iconLabel = (name: string) => {
    try {
      return t(`iconNames.${name}`);
    } catch {
      return name;
    }
  };

  // Owner §6 — ordered news media (first = cover). Stored as a JSON string
  // in imagesJson; the picker edits the parsed list, save re-serializes.
  const newsImages = useMemo(() => {
    if (entity !== "news") return [] as string[];
    try {
      const parsed: unknown = JSON.parse(String(values.imagesJson ?? "[]"));
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  }, [entity, values.imagesJson]);

  const setNewsImages = (urls: string[]) => {
    setValue("imagesJson", JSON.stringify(urls));
    // Cover stays mirrored into `image` so every existing card reader
    // (home news section, grid, related posts) keeps working unchanged.
    if (urls.length) setValue("image", urls[0]);
  };

  /* Owner round 7 §6 — doctor image becomes the news-style media picker
     (upload + library). EXACTLY ONE image: a 1-slot picker whose first
     entry is the doctor's photo. */
  const doctorImage = useMemo(
    () => (entity === "doctors" && values.image ? [String(values.image)] : []),
    [entity, values.image]
  );
  const setDoctorImage = (urls: string[]) => {
    setValue("image", urls[0] ?? "");
  };

  // Owner round 7 §7 — gallery still/video slots through the same picker.
  const beforeImages = useMemo(
    () =>
      entity === "gallery" && values.beforeImage
        ? [String(values.beforeImage)]
        : [],
    [entity, values.beforeImage]
  );
  const afterImages = useMemo(
    () =>
      entity === "gallery" && values.afterImage
        ? [String(values.afterImage)]
        : [],
    [entity, values.afterImage]
  );
  const videoFiles = useMemo(
    () =>
      entity === "gallery" && values.videoUrl ? [String(values.videoUrl)] : [],
    [entity, values.videoUrl]
  );

  /* Owner round 7 §6 — unsaved-changes guard. `dirty` = any deviation from
     the item's initial snapshot; intercepts (a) browser unload and (b) the
     editor's own leave links behind a confirm modal. The snapshot lives in
     STATE (not a ref) so render-time comparison never touches refs. */
  const [initialSnapshot, setInitialSnapshot] = useState(() =>
    JSON.stringify(normalizeInitial(entity, initial ?? {}))
  );
  const dirty = useMemo(
    () => JSON.stringify(values) !== initialSnapshot,
    [values, initialSnapshot]
  );
  const [leaveGuardOpen, setLeaveGuardOpen] = useState(false);
  const pendingLeaveRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  /** Guarded leave: confirm → run the pending navigation; cancel → stay. */
  const requestLeave = (navigate: () => void) => {
    if (!dirty) {
      navigate();
      return;
    }
    pendingLeaveRef.current = navigate;
    setLeaveGuardOpen(true);
  };

  const confirmLeave = () => {
    setLeaveGuardOpen(false);
    const navigate = pendingLeaveRef.current;
    pendingLeaveRef.current = null;
    navigate?.();
  };

  /**
   * Owner §3 — «ترجمه خودکار»: fill the OTHER language tabs from the
   * ACTIVE tab via the server route (OpenRouter, key stays server-side).
   * The user can edit everything afterwards; failures answer with stable
   * error codes mapped to localized toasts, never a raw crash.
   */
  async function autoTranslate() {
    if (translating) return;
    const readFields = (lang: "fa" | "en" | "ar") =>
      Object.fromEntries(
        config.localized.map((field) => [
          field.base,
          String(values[`${field.base}${langCaps[lang]}`] ?? ""),
        ])
      );
    const sourceFields = readFields(activeLang);
    const firstFieldKey = config.localized[0].base;
    if (!String(sourceFields[firstFieldKey] ?? "").trim()) {
      toast.error(t("translateEmpty"));
      return;
    }
    setTranslating(true);
    try {
      const response = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceLocale: activeLang,
          fields: sourceFields,
        }),
      });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        data?: Record<string, Record<string, string>>;
      } | null;
      if (response.ok && json?.ok && json.data) {
        for (const lang of ["fa", "en", "ar"] as const) {
          if (lang === activeLang) continue;
          const incoming = json.data[lang];
          if (!incoming) continue;
          for (const field of config.localized) {
            const text = incoming[field.base];
            if (typeof text === "string" && text.trim()) {
              setValue(`${field.base}${langCaps[lang]}`, text);
            }
          }
        }
        toast.success(t("translateDone"));
      } else {
        const code = json?.error ?? "MODEL_FAILED";
        const key =
          code === "RATE_LIMITED"
            ? "translateRate"
            : code === "KEY_MISSING"
              ? "translateNoKey"
              : "translateFailed";
        toast.error(t(key));
      }
    } catch {
      toast.error(t("translateFailed"));
    } finally {
      setTranslating(false);
    }
  }

  /** Clinic entities (Orchard): map editor values -> the proxy payload schema. */
  function buildClinicPayload(): Record<string, unknown> {
    if (entity === "services") {
      return {
        titleFa: values.titleFa,
        titleEn: values.titleEn ?? "",
        titleAr: values.titleAr ?? "",
        descFa: values.descFa,
        descEn: values.descEn ?? "",
        descAr: values.descAr ?? "",
        icon: values.icon || "Sparkles",
        durationMin:
          values.durationMin === "" || values.durationMin === null
            ? null
            : Number(values.durationMin),
        price: values.price === "" || values.price === null ? 0 : Number(values.price),
        order: Number(values.order ?? 0),
        published: Boolean(values.published),
      };
    }
    return {
      nameFa: values.nameFa,
      nameEn: values.nameEn ?? "",
      nameAr: values.nameAr ?? "",
      specialtyFa: values.specialtyFa,
      specialtyEn: values.specialtyEn ?? "",
      specialtyAr: values.specialtyAr ?? "",
      subSpecialty: values.subSpecialty ?? "",
      bioFa: values.bioFa,
      bioEn: values.bioEn ?? "",
      bioAr: values.bioAr ?? "",
      image: values.image || "/images/doctor-1.png",
      experienceYears:
        values.experienceYears === "" || values.experienceYears === null
          ? null
          : Number(values.experienceYears),
      pricePerVisit:
        values.pricePerVisit === "" || values.pricePerVisit === null
          ? null
          : Number(values.pricePerVisit),
      linkedUserId:
        typeof values.linkedUserId === "string" && values.linkedUserId.trim().length > 0
          ? values.linkedUserId.trim()
          : undefined,
      order: Number(values.order ?? 0),
      published: Boolean(values.published),
    };
  }

  /** Owner round 7 §6 — TWO-STEP SAVE: the Save button opens the center
      confirm modal; only «بله، ذخیره کن» performs the write. The saving ref
      gate below makes rapid double confirms harmless. */
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const savingRef = useRef(false);

  async function performSave() {
    if (missing || savingRef.current) {
      if (missing) toast.error(t("saveFailed"));
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = isClinicEntity
        ? buildClinicPayload()
        : { ...values };
      if (!isClinicEntity) {
        delete payload.id;
        delete payload.createdAt;
        delete payload.updatedAt;
        if (entity === "news") {
          payload.publishedAt = values.publishedAt
            ? new Date(values.publishedAt as string).toISOString()
            : undefined;
          // Owner §6 — ordered gallery: serialize the list and keep the
          // cover mirrored into `image` (single source for card readers).
          payload.imagesJson = newsImages.length
            ? JSON.stringify(newsImages)
            : undefined;
          if (newsImages.length) payload.image = newsImages[0];
        }
        if (entity === "gallery") {
          // Owner round 7 §7 — still mode mirrors the AFTER image into the
          // cover column (card readers keep working); video mode keeps the
          // stored cover untouched.
          if (!values.isVideo && values.afterImage) {
            payload.image = values.afterImage;
          }
        }
      }
      // Clinic entities go through the Orchard-backed proxy; news/gallery
      // keep the local Prisma-backed generic endpoints.
      const endpoint = isClinicEntity
        ? mode === "create"
          ? `/api/admin/clinic/${entity}`
          : `/api/admin/clinic/${entity}/${id}`
        : mode === "create"
          ? `/api/admin/${entity}`
          : `/api/admin/${entity}/${id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : isClinicEntity ? "PUT" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      toast.success(t("savedToast"));
      setInitialSnapshot(JSON.stringify(values)); // saved baseline
      router.push(`/${locale}/admin/${entity}`);
      router.refresh();
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* General fields */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-extrabold">
            {t("generalTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          {config.slug ? (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="editor-slug">{t("slug")}</Label>
              <Input
                id="editor-slug"
                dir="ltr"
                value={String(values.slug ?? "")}
                onChange={(e) => {
                  slugTouched.current = true;
                  setValue("slug", e.target.value);
                }}
                onBlur={() => markTouched("slug")}
                aria-invalid={isFieldInvalid("slug") || undefined}
                aria-describedby={
                  isFieldInvalid("slug") ? "editor-slug-error" : "editor-slug-hint"
                }
              />
              {isFieldInvalid("slug") ? (
                <p
                  id="editor-slug-error"
                  role="alert"
                  className="text-xs font-semibold text-destructive"
                >
                  {t("fieldRequired")}
                </p>
              ) : (
                <p id="editor-slug-hint" className="text-xs text-muted-foreground">
                  {t("slugHint")}
                </p>
              )}
            </div>
          ) : null}

          {config.icon ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-icon">{t("icon")}</Label>
              {/* Owner round 7 §5a — icon option labels follow the UI locale
                  (fa → Persian, en → English, ar → Arabic); the stored value
                  stays the icon name. */}
              <Select
                value={String(values.icon ?? "Sparkles")}
                onValueChange={(v) => setValue("icon", v)}
              >
                <SelectTrigger id="editor-icon" className="w-full">
                  <span className="flex items-center gap-2">
                    <ServiceIcon
                      name={String(values.icon ?? "Sparkles")}
                      className="size-4 text-gold"
                    />
                    {iconLabel(String(values.icon))}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {serviceIconOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      <span className="flex items-center gap-2">
                        <ServiceIcon name={name} className="size-4 text-gold" />
                        {iconLabel(name)}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t("iconHint")}</p>
            </div>
          ) : null}

          {config.category ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-category">{t("category")}</Label>
              <Select
                value={String(values.categoryKey ?? config.category[0])}
                onValueChange={(v) => setValue("categoryKey", v)}
              >
                <SelectTrigger id="editor-category" className="w-full">
                  {entity === "news"
                    ? newsCategoryT(String(values.categoryKey))
                    : categoryT(String(values.categoryKey))}
                </SelectTrigger>
                <SelectContent>
                  {config.category.map((key) => (
                    <SelectItem key={key} value={key}>
                      {entity === "news"
                        ? newsCategoryT(key)
                        : categoryT(key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t("categoryHint")}</p>
            </div>
          ) : null}

          {config.duration ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-duration">{t("duration")}</Label>
              <Input
                id="editor-duration"
                type="number"
                dir="ltr"
                min={15}
                max={600}
                value={String(values.durationMin ?? "")}
                onChange={(e) => setValue("durationMin", e.target.value)}
              />
              {/* Owner round 7 §5b/§5d — helper under EVERY field; empty is
                  a valid state (optional) and still saves. */}
              <p className="text-xs text-muted-foreground">{t("durationHint")}</p>
            </div>
          ) : null}

          {config.price ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-price">{t("price")}</Label>
              <Input
                id="editor-price"
                type="number"
                dir="ltr"
                min={0}
                step={50000}
                value={String(values.price ?? "")}
                onChange={(e) => setValue("price", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("priceHint")}</p>
            </div>
          ) : null}

          {config.subSpecialty ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-subSpecialty">{t("subSpecialty")}</Label>
              <Input
                id="editor-subSpecialty"
                dir="auto"
                value={String(values.subSpecialty ?? "")}
                onChange={(e) => setValue("subSpecialty", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("subSpecialtyHint")}</p>
            </div>
          ) : null}

          {config.experience ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-experienceYears">{t("experienceYears")}</Label>
              <Input
                id="editor-experienceYears"
                type="number"
                dir="ltr"
                min={0}
                max={80}
                value={String(values.experienceYears ?? "")}
                onChange={(e) => setValue("experienceYears", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("experienceHint")}</p>
            </div>
          ) : null}

          {config.visitPrice ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-pricePerVisit">{t("pricePerVisit")}</Label>
              <Input
                id="editor-pricePerVisit"
                type="number"
                dir="ltr"
                min={0}
                step={50000}
                value={String(values.pricePerVisit ?? "")}
                onChange={(e) => setValue("pricePerVisit", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("visitPriceHint")}</p>
            </div>
          ) : null}

          {config.linkedUser ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-linkedUserId">{t("linkedUserId")}</Label>
              <LinkedUserPicker
                value={String(values.linkedUserId ?? "")}
                onChange={(id) => setValue("linkedUserId", id)}
              />
              <p className="text-xs text-muted-foreground">{t("linkedUserIdHint")}</p>
            </div>
          ) : null}

          {config.order ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-order">{t("order")}</Label>
              <Input
                id="editor-order"
                type="number"
                dir="ltr"
                min={0}
                max={999}
                value={String(values.order ?? 0)}
                onChange={(e) => setValue("order", e.target.value || 0)}
              />
              <p className="text-xs text-muted-foreground">{t("orderHint")}</p>
            </div>
          ) : null}

          {config.publishedAt ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-publishedAt">{t("publishedAt")}</Label>
              {/* Owner §1 — Jalali publish date: the SAME irani-calendar
                  wrapper as the booking form (Persian month/day grid, glass
                  surface via .clinic-jalali), with a plain 24h time field.
                  The stored value stays the datetime-local Gregorian
                  contract — one conversion path. */}
              <JalaliDateTimeInput
                id="editor-publishedAt"
                value={String(values.publishedAt ?? "")}
                onChange={(v) => setValue("publishedAt", v)}
                placeholder={t("publishedAtPlaceholder")}
              />
            </div>
          ) : null}

          {config.image && entity === "news" ? (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="editor-image">{t("mediaTitle")}</Label>
              {/* Owner §6 — WordPress-like media manager (upload dropzone,
                  first image = cover, ordered gallery, media library drawer)
                  replaces the old path dropdown for news. */}
              <NewsMediaPicker value={newsImages} onChange={setNewsImages} />
              <p className="text-xs text-muted-foreground">{t("mediaHint")}</p>
            </div>
          ) : config.image && entity === "doctors" ? (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="editor-image">{t("image")}</Label>
              {/* Owner round 7 §6b — news-style media picker (upload +
                  library) replaces the path-only dropdown. EXACTLY ONE image:
                  a 1-slot picker; save stays blocked while it is empty. */}
              <NewsMediaPicker
                value={doctorImage}
                onChange={setDoctorImage}
                max={1}
              />
              {doctorImage.length === 0 ? (
                <p role="alert" className="text-xs font-semibold text-destructive">
                  {t("fieldRequired")}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">{t("imageHint")}</p>
              )}
            </div>
          ) : null}
          {/* Owner round §3 — the legacy single «تصویر» path dropdown is gone
              for gallery: it competed with the before/after dropzones below.
              ContentGallery.image survives ONLY as the hidden after-image
              mirror written at save time (cover data for older consumers). */}

          {/* Owner round 7 §7 — gallery sample media. Still mode (default):
              TWO required image slots (before / after) through the news-style
              picker. Video mode: one video upload; before/after not required
              (the clinician explains them inside the video). */}
          {entity === "gallery" ? (
            <div className="flex flex-col gap-4 rounded-input border border-border bg-muted/40 p-4 sm:col-span-2">
              <div className="flex items-center gap-3">
                <IosSwitch
                  checked={Boolean(values.isVideo)}
                  onCheckedChange={(v) => setValue("isVideo", v)}
                  ariaLabel={t("videoToggle")}
                />
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="editor-isVideo">{t("videoToggle")}</Label>
                  <p className="text-xs text-muted-foreground">{t("videoToggleHint")}</p>
                </div>
              </div>

              {values.isVideo ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="editor-video">{t("videoFile")}</Label>
                  <NewsMediaPicker
                    value={videoFiles}
                    onChange={(urls) => setValue("videoUrl", urls[0] ?? "")}
                    accept="video"
                    max={1}
                  />
                  {videoFiles.length === 0 ? (
                    <p role="alert" className="text-xs font-semibold text-destructive">
                      {t("fieldRequired")}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="editor-before">{t("beforeImage")}</Label>
                    <NewsMediaPicker
                      value={beforeImages}
                      onChange={(urls) => setValue("beforeImage", urls[0] ?? "")}
                      max={1}
                    />
                    {beforeImages.length === 0 ? (
                      <p role="alert" className="text-xs font-semibold text-destructive">
                        {t("fieldRequired")}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="editor-after">{t("afterImage")}</Label>
                    <NewsMediaPicker
                      value={afterImages}
                      onChange={(urls) => setValue("afterImage", urls[0] ?? "")}
                      max={1}
                    />
                    {afterImages.length === 0 ? (
                      <p role="alert" className="text-xs font-semibold text-destructive">
                        {t("fieldRequired")}
                      </p>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <div className="flex items-center gap-3 rounded-input border border-border bg-muted/40 p-4 sm:col-span-2">
            {/* Owner §5 — real iOS-size switches (51×31 track, 27 thumb,
                gold ON / grey OFF) everywhere in the admin. */}
            <IosSwitch
              checked={Boolean(values.published)}
              onCheckedChange={(v) => setValue("published", v)}
              ariaLabel={t("published")}
            />
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="editor-published">{t("published")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("publishedHint")}
              </p>
            </div>
          </div>

          {/* Phase 19 §12.3 — Featured Event control (news only). Bound to
              the stored `isFeatured` column: enabling it gives the homepage
              card the gold border, disabling restores the normal look. */}
          {config.featured ? (
            <div className="flex items-center gap-3 rounded-input border border-gold/30 bg-gold/[0.06] p-4 sm:col-span-2">
              <IosSwitch
                checked={Boolean(values.isFeatured)}
                onCheckedChange={(v) => setValue("isFeatured", v)}
                ariaLabel={t("featured")}
              />
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="editor-featured">{t("featured")}</Label>
                <p className="text-xs text-muted-foreground">
                  {t("featuredHint")}
                </p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Localized fields */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-extrabold">
            {t("localizedTitle")}
          </CardTitle>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("subtitle")}
          </p>
          {/* Owner round §3 — «ترجمه خودکار» on EVERY multilingual block,
              news INCLUDED: the button used to render only for non-news
              entities (the owner's screenshot showed the news fa/en/ar panel
              with NO translate control). The handler is entity-agnostic
              (config.localized); the OpenRouter key stays server-side and a
              missing key fails soft (translateNoKey) — never a fake
              translation. */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={autoTranslate}
              disabled={translating}
              className="text-gold"
            >
              {translating ? (
                <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Languages className="me-2 size-4" aria-hidden="true" />
              )}
              {translating ? t("translating") : t("autoTranslate")}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t("autoTranslateHint")}
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs
            value={activeLang}
            onValueChange={(value) =>
              setActiveLang(value as "fa" | "en" | "ar")
            }
            className="w-full"
          >
            <TabsList className="grid w-full max-w-md grid-cols-3">
              <TabsTrigger value="fa">{t("tabFa")}</TabsTrigger>
              <TabsTrigger value="en">{t("tabEn")}</TabsTrigger>
              <TabsTrigger value="ar">{t("tabAr")}</TabsTrigger>
            </TabsList>
            {(["fa", "en", "ar"] as const).map((lang) => (
              <TabsContent
                key={lang}
                value={lang}
                className="mt-5 flex flex-col gap-5"
              >
                {config.localized.map((field) => {
                  const key = `${field.base}${langCaps[lang]}`;
                  const value = String(values[key] ?? "");
                  const id = `editor-${field.base}-${lang}`;
                  const invalid = isFieldInvalid(key);
                  return (
                    <div key={field.base} className="flex flex-col gap-2">
                      <Label htmlFor={id}>{t(field.label)}</Label>
                      {field.input === "input" ? (
                        <Input
                          id={id}
                          dir={lang === "en" ? "ltr" : "rtl"}
                          value={value}
                          onChange={(e) => setLocalized(field.base, lang, e.target.value)}
                          onBlur={() => markTouched(key)}
                          aria-invalid={invalid || undefined}
                          aria-describedby={invalid ? `${id}-error` : `${id}-hint`}
                        />
                      ) : (
                        <Textarea
                          id={id}
                          dir={lang === "en" ? "ltr" : "rtl"}
                          rows={field.rows ?? 4}
                          value={value}
                          onChange={(e) => setLocalized(field.base, lang, e.target.value)}
                          onBlur={() => markTouched(key)}
                          aria-invalid={invalid || undefined}
                          aria-describedby={invalid ? `${id}-error` : `${id}-hint`}
                        />
                      )}
                      {/* Owner round 7 §5b/§6a/§7a — helper under EVERY
                          localized field (news-editor density). */}
                      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                        {t(`${field.label}Hint`)}
                      </p>
                      {invalid ? (
                        <p
                          id={`${id}-error`}
                          role="alert"
                          className="text-xs font-semibold text-destructive"
                        >
                          {t("fieldRequired")}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      {/* Actions — Owner round 7 §6: Save is a TWO-STEP flow (center confirm
          modal); the leave links are guarded by the unsaved-changes modal. */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="gold"
          onClick={() => setSaveConfirmOpen(true)}
          // Owner round §1 — Save follows the shared dim-until-valid policy:
          // dimmed while ANY required field is invalid/empty, vivid gold only
          // when the form is valid. The WRITE itself happens only after the
          // confirm modal («آیا از ذخیره تغییرات مطمئن هستید؟») is accepted.
          disabled={saving || missing}
          aria-disabled={saving || missing}
          className={cn(
            "font-bold",
            !missing && !saving ? "shadow-gold" : "opacity-50 shadow-none"
          )}
        >
          {saving ? (
            <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="me-2 size-4" aria-hidden="true" />
          )}
          {saving ? t("saving") : t("save")}
        </Button>
        <Button
          variant="outline"
          onClick={() => requestLeave(() => router.push(`/${locale}/admin/${entity}`))}
        >
          {t("cancel")}
        </Button>
        <button
          type="button"
          onClick={() => requestLeave(() => router.push(`/${locale}/admin/${entity}`))}
          className="ms-auto inline-flex items-center text-sm text-muted-foreground transition-colors hover:text-gold"
        >
          {t("backToList")}
        </button>
      </div>

      {/* Two-step save confirmation (owner round 7 §6). */}
      <AlertDialog open={saveConfirmOpen} onOpenChange={setSaveConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmSaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("confirmSaveBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>{t("confirmNo")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(event) => {
                // Prevent the dialog's auto-close from killing the async save.
                event.preventDefault();
                void performSave().then(() => setSaveConfirmOpen(false));
              }}
            >
              {saving ? (
                <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {t("confirmYes")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unsaved-changes guard (owner round 7 §6): leave = confirm,
          cancel = stay on the editor. */}
      <AlertDialog open={leaveGuardOpen} onOpenChange={setLeaveGuardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("unsavedTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("unsavedBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => (pendingLeaveRef.current = null)}>
              {t("unsavedStay")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmLeave}>
              {t("unsavedLeave")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/**
 * Owner round §2 — the publish TIME picker, redesigned for the admin theme.
 * The old plain <Input type="time"> opened the browser's NATIVE picker
 * (triple column hour/minute/AM-PM with default blue selected cells — foreign
 * to the glass green/gold admin). This control is a glass popover with two
 * 40px touch-friendly scroll columns — ساعت 00–23 and دقیقه in 5-minute
 * steps — a gold selected state, 24h display (no AM/PM), and scroll-to-
 * selected on open. Stored contract unchanged: the "HH:mm" slice of the
 * datetime-local string.
 */
function PublishTimePicker({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}) {
  const t = useTranslations("admin.editor");
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutes = Array.from({ length: 12 }, (_, i) =>
    String(i * 5).padStart(2, "0"),
  );

  const hour = /^([01]\d|2[0-3]):/.test(value) ? value.slice(0, 2) : "";
  const minute =
    hour && /^\d\d:([0-5]\d)$/.test(value) ? value.slice(3, 5) : "";

  /* Open with both columns scrolled to the current selection. */
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      listRef.current
        ?.querySelectorAll("[data-selected=true]")
        .forEach((el) => el.scrollIntoView({ block: "center" }));
    }, 30);
    return () => window.clearTimeout(id);
  }, [open]);

  const pickHour = (h: string) => onChange(`${h}:${minute || "00"}`);
  const pickMinute = (m: string) => onChange(`${hour || "09"}:${m}`);

  const renderColumn = (
    label: string,
    items: string[],
    selected: string,
    onPick: (v: string) => void,
  ) => (
    <div className="min-w-0 flex-1" dir="ltr">
      <p
        className={cn(
          "mb-1.5 rounded-input bg-muted/60 py-1 text-center",
          "text-[11px] font-bold uppercase tracking-wider text-muted-foreground",
        )}
      >
        {label}
      </p>
      <ScrollArea className="h-52 rounded-input border border-border/60 bg-background/60">
        <div role="listbox" aria-label={label} className="p-1">
          {items.map((item) => {
            const isSelected = item === selected;
            return (
              <button
                key={item}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected || undefined}
                onClick={() => onPick(item)}
                className={cn(
                  "flex h-10 w-full items-center justify-center rounded-input text-sm font-bold tabular-nums transition-colors duration-150",
                  isSelected
                    ? "bg-gold text-gold-contrast shadow-gold"
                    : "text-foreground/80 hover:bg-gold/15 hover:text-gold",
                )}
              >
                {item}
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          dir="ltr"
          aria-label={ariaLabel}
          className={cn(
            "inline-flex h-9 min-w-[7.5rem] items-center justify-center gap-2 rounded-input",
            "border border-input bg-transparent px-3 text-sm font-bold tabular-nums text-foreground",
            "shadow-xs transition-[border-color,box-shadow] duration-200",
            "hover:border-gold/50 hover:shadow-gold focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            !value && "text-muted-foreground",
          )}
        >
          <Clock className="size-4 text-gold" aria-hidden="true" />
          {value || "--:--"}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="start">
        <div ref={listRef} className="flex gap-2">
          {renderColumn(t("timeHour"), hours, hour, pickHour)}
          {renderColumn(t("timeMinute"), minutes, minute, pickMinute)}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * News publish datetime — Jalali (Persian) calendar from the irani-calendar
 * package (owner round: full calendar refactor; the booking form's shared
 * JalaliDateField wrapper) plus a plain 24h time field — the package has no
 * time picker and no plugin system, so time lives in its own input.
 *
 * Stored contract stays the Gregorian datetime-local string
 * ("YYYY-MM-DDTHH:mm", admin's local wall clock) — one conversion path,
 * exactly like the booking form's ISO contract.
 */
function JalaliDateTimeInput({
  value,
  onChange,
  id,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
  placeholder?: string;
}) {
  const datePart = value ? value.slice(0, 10) : "";
  const timePart = value && value.length >= 16 ? value.slice(11, 16) : "";

  return (
    <div id={id} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <JalaliDateField
        className="min-w-0 flex-1"
        mode="publish"
        value={datePart}
        onChange={(iso) =>
          // Picking a date with no time yet defaults to a deterministic
          // 09:00 editorial slot; clearing the date clears the datetime.
          onChange(iso ? `${iso}T${timePart || "09:00"}` : "")
        }
        placeholder={placeholder}
        showTodayButton
      />
      {/* Owner round §2 — the native <Input type="time"> (blue triple-column
          browser picker) is replaced by the glass PublishTimePicker above
          (24h, gold selected cells, ≥40px rows). */}
      <PublishTimePicker
        value={timePart}
        onChange={(next) => {
          if (!next || !datePart) return; // date first, then time
          onChange(`${datePart}T${next}`);
        }}
        ariaLabel={placeholder ?? id}
      />
    </div>
  );
}

/**
 * Doctor account picker (P0 remediation): lists REAL Orchard accounts from
 * the ManageClinic-guarded /api/admin/clinic/linkable-users proxy instead of
 * accepting a raw LinkedUserId string. The backend validates the chosen id
 * on every save (400 linked_user_not_found), and a doctor without a linked
 * account is clearly non-bookable.
 */
function LinkedUserPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const [users, setUsers] = useState<OrchardLinkableUser[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/clinic/linkable-users")
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((payload: { data?: OrchardLinkableUser[] }) => {
        if (alive) setUsers(Array.isArray(payload?.data) ? payload.data : []);
      })
      .catch(() => {
        if (alive) setUsers([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const noneValue = "__none__";
  const known = users?.some((u) => u.userId === value) ?? false;

  return (
    <Select
      value={value && known ? value : value ? "__stale__" : noneValue}
      onValueChange={(next) => onChange(next === noneValue || next === "__stale__" ? "" : next)}
      disabled={users === null}
    >
      <SelectTrigger id="editor-linkedUserId" dir="ltr" className="w-full">
        <SelectValue
          placeholder={users === null ? "…" : undefined}
        />
      </SelectTrigger>
      <SelectContent className="max-h-64 overflow-y-auto">
        <SelectItem value={noneValue}>—</SelectItem>
        {value && !known ? (
          <SelectItem value="__stale__">{value}</SelectItem>
        ) : null}
        {(users ?? []).map((user) => (
          <SelectItem key={user.userId} value={user.userId}>
            {user.userName}
            {user.email ? ` · ${user.email}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
