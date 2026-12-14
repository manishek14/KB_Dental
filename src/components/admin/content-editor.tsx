"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import type { OrchardLinkableUser } from "@/lib/orchard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ServiceIcon } from "@/components/shared/service-icon";
import {
  galleryCategoryKeys,
  mediaLibrary,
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
    order: 0,
    published: true,
  },
};

type Values = Record<string, string | number | boolean | null>;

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
      values[key] = new Date(value as string).toISOString().slice(0, 16);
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
    return required.some(
      (key) =>
        typeof values[key] !== "string" ||
        (values[key] as string).trim().length === 0
    );
  }, [config, values]);

  const isClinicEntity = entity === "services" || entity === "doctors";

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

  async function onSave() {
    if (missing) {
      toast.error(t("saveFailed"));
      return;
    }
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
      router.push(`/${locale}/admin/${entity}`);
      router.refresh();
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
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
              />
              <p className="text-xs text-muted-foreground">{t("slugHint")}</p>
            </div>
          ) : null}

          {config.icon ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-icon">{t("icon")}</Label>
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
                    {String(values.icon)}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {serviceIconOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      <span className="flex items-center gap-2">
                        <ServiceIcon name={name} className="size-4 text-gold" />
                        {name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
            </div>
          ) : null}

          {config.publishedAt ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="editor-publishedAt">{t("publishedAt")}</Label>
              <Input
                id="editor-publishedAt"
                type="datetime-local"
                dir="ltr"
                value={String(values.publishedAt ?? "")}
                onChange={(e) => setValue("publishedAt", e.target.value)}
              />
            </div>
          ) : null}

          {config.image ? (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="editor-image">{t("image")}</Label>
              <div className="flex items-center gap-4">
                <Select
                  value={String(values.image ?? mediaLibrary[0])}
                  onValueChange={(v) => setValue("image", v)}
                >
                  <SelectTrigger id="editor-image" className="w-full sm:w-80">
                    {String(values.image)}
                  </SelectTrigger>
                  <SelectContent>
                    {mediaLibrary.map((path) => (
                      <SelectItem key={path} value={path}>
                        {path}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative size-16 shrink-0 overflow-hidden rounded-input border border-border">
                  <Image
                    src={String(values.image ?? mediaLibrary[0])}
                    alt=""
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{t("imageHint")}</p>
            </div>
          ) : null}

          <div className="flex items-center gap-3 rounded-input border border-border bg-muted/40 p-4 sm:col-span-2">
            <Switch
              id="editor-published"
              checked={Boolean(values.published)}
              onCheckedChange={(v) => setValue("published", v)}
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
              <Switch
                id="editor-featured"
                checked={Boolean(values.isFeatured)}
                onCheckedChange={(v) => setValue("isFeatured", v)}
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
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="fa" className="w-full">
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
                  return (
                    <div key={field.base} className="flex flex-col gap-2">
                      <Label htmlFor={id}>{t(field.label)}</Label>
                      {field.input === "input" ? (
                        <Input
                          id={id}
                          dir={lang === "en" ? "ltr" : "rtl"}
                          value={value}
                          onChange={(e) => setLocalized(field.base, lang, e.target.value)}
                        />
                      ) : (
                        <Textarea
                          id={id}
                          dir={lang === "en" ? "ltr" : "rtl"}
                          rows={field.rows ?? 4}
                          value={value}
                          onChange={(e) => setLocalized(field.base, lang, e.target.value)}
                        />
                      )}
                    </div>
                  );
                })}
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="gold"
          onClick={onSave}
          disabled={saving}
          className="font-bold shadow-gold"
        >
          {saving ? (
            <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="me-2 size-4" aria-hidden="true" />
          )}
          {saving ? t("saving") : t("save")}
        </Button>
        <Button asChild variant="outline">
          <Link href={`/admin/${entity}`}>{t("cancel")}</Link>
        </Button>
        <Link
          href={`/admin/${entity}`}
          className="ms-auto inline-flex items-center text-sm text-muted-foreground transition-colors hover:text-gold"
        >
          {t("backToList")}
        </Link>
      </div>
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
