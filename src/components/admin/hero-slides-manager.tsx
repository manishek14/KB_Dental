"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2, Images, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
/**
 * Owner round §8 — Hero Slider CMS manager (client editor on /admin/hero).
 *
 * CRUD against /api/admin/hero-slides; images come from the EXISTING media
 * library (/api/admin/media) — the server dimension-checks every hero image
 * (landscape ~16:9, ≥1920×1080) and rejects anything else with a machine
 * reason the manager renders truthfully.
 */

interface HeroSlideRow {
  id: string;
  image: string;
  imageAlt: string;
  titleStartFa: string;
  titleStartEn: string;
  titleStartAr: string;
  titleHighlightFa: string;
  titleHighlightEn: string;
  titleHighlightAr: string;
  subtitleFa: string;
  subtitleEn: string;
  subtitleAr: string;
  ctaVisible: boolean;
  textVisible: boolean;
  sort: number;
  published: boolean;
}

interface MediaRow {
  url: string;
  filename: string;
  mimeType: string;
}

const EMPTY: Omit<HeroSlideRow, "id"> = {
  image: "",
  imageAlt: "",
  titleStartFa: "",
  titleStartEn: "",
  titleStartAr: "",
  titleHighlightFa: "",
  titleHighlightEn: "",
  titleHighlightAr: "",
  subtitleFa: "",
  subtitleEn: "",
  subtitleAr: "",
  ctaVisible: true,
  textVisible: true,
  sort: 0,
  published: true,
};

/** Small fetch helper: JSON body + HTTP-status honesty. */
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return (await res.json()) as T;
}

const HERO_ERROR_KEYS: Record<string, string> = {
  HERO_IMAGE_INVALID_SOURCE: "errorImageSource",
  HERO_IMAGE_DIMENSIONS: "errorImageDimensions",
  HERO_IMAGE_MISSING: "errorImageMissing",
  HERO_IMAGE_UNREADABLE: "errorImageUnreadable",
  HERO_VALIDATION_FAILED: "errorValidation",
  HERO_NOT_FOUND: "errorGeneric",
};

export function HeroSlidesManager() {
  const t = useTranslations("admin.hero");
  const [rows, setRows] = useState<HeroSlideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [draft, setDraft] = useState<Omit<HeroSlideRow, "id">>(EMPTY);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getJson<{ data: HeroSlideRow[] }>(
        "/api/admin/hero-slides",
      );
      setRows(res.data ?? []);
    } catch {
      toast.error(t("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // First paint stays synchronous; the fetch resolves async so the
      // effect never triggers a cascading synchronous setState.
      await Promise.resolve();
      if (!cancelled) void load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const loadMedia = useCallback(async () => {
    try {
      const res = await getJson<{ data: MediaRow[] }>("/api/admin/media");
      setMedia(res.data ?? []);
    } catch {
      // media library failure leaves the manual-URL path usable
    }
  }, []);

  const patch = useCallback(
    async (id: string, changes: Partial<HeroSlideRow>) => {
      const res = await fetch(`/api/admin/hero-slides/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        toast.error(
          t(HERO_ERROR_KEYS[json?.error ?? ""] ?? "errorGeneric"),
        );
        return false;
      }
      await load();
      return true;
    },
    [load, t],
  );

  const create = useCallback(async () => {
    if (!draft.titleStartFa || !draft.titleStartEn || !draft.titleStartAr || !draft.image) {
      toast.error(t("errorValidation"));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/hero-slides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        toast.error(t(HERO_ERROR_KEYS[json?.error ?? ""] ?? "errorGeneric"));
        return;
      }
      toast.success(t("created"));
      setDraft(EMPTY);
      await load();
    } finally {
      setSaving(false);
    }
  }, [draft, load, t]);

  const remove = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/admin/hero-slides/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error(t("errorGeneric"));
        return;
      }
      await load();
    },
    [load, t],
  );

  return (
    <div className="flex flex-col gap-6">
      {/* New slide editor */}
      <Card>
        <CardHeader className="flex-row items-center justify-between pb-4">
          <CardTitle className="text-lg font-extrabold">{t("newSlide")}</CardTitle>
          <Button
            variant="outline"
            size="sm"
            className="font-bold"
            onClick={() => {
              setMediaOpen((v) => !v);
              void loadMedia();
            }}
          >
            <Images className="me-2 size-4" aria-hidden="true" />
            {t("pickFromLibrary")}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {mediaOpen && (
            <div className="max-h-52 overflow-y-auto rounded-input border border-border p-2">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {media.map((m) => (
                  <button
                    key={m.url}
                    type="button"
                    onClick={() => {
                      setDraft((d) => ({ ...d, image: m.url }));
                      setMediaOpen(false);
                    }}
                    className="overflow-hidden rounded-input border border-border/60 transition hover:border-gold"
                    title={m.filename}
                  >
                    <img src={m.url} alt="" className="h-16 w-full object-cover" />
                  </button>
                ))}
                {media.length === 0 && (
                  <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
                    {t("mediaEmpty")}
                  </p>
                )}
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="hero-image">{t("image")}</Label>
              <Input
                id="hero-image"
                dir="ltr"
                value={draft.image}
                onChange={(e) => setDraft((d) => ({ ...d, image: e.target.value }))}
                placeholder="/api/media/…"
              />
              <p className="text-xs text-muted-foreground">{t("imageHint")}</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="hero-alt">{t("imageAlt")}</Label>
              <Input
                id="hero-alt"
                value={draft.imageAlt}
                onChange={(e) => setDraft((d) => ({ ...d, imageAlt: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["Fa", "En", "Ar"] as const).map((loc) => (
              <div key={loc} className="grid gap-1.5">
                <Label htmlFor={`hero-title-${loc}`}>{t(`titleStart.${loc.toLowerCase()}`)}</Label>
                <Input
                  id={`hero-title-${loc}`}
                  value={draft[`titleStart${loc}`]}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [`titleStart${loc}`]: e.target.value }))
                  }
                />
                <Input
                  className="mt-1"
                  placeholder={t("titleHighlightPlaceholder")}
                  value={draft[`titleHighlight${loc}`]}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [`titleHighlight${loc}`]: e.target.value }))
                  }
                />
                <Input
                  className="mt-1"
                  placeholder={t("subtitlePlaceholder")}
                  value={draft[`subtitle${loc}`]}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [`subtitle${loc}`]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-sm font-bold">
              <Switch
                checked={draft.ctaVisible}
                onCheckedChange={(v) => setDraft((d) => ({ ...d, ctaVisible: v }))}
              />
              {t("ctaVisible")}
            </label>
            <label className="flex items-center gap-2 text-sm font-bold">
              <Switch
                checked={draft.textVisible}
                onCheckedChange={(v) => setDraft((d) => ({ ...d, textVisible: v }))}
              />
              {t("textVisible")}
            </label>
            <label className="flex items-center gap-2 text-sm font-bold">
              <Switch
                checked={draft.published}
                onCheckedChange={(v) => setDraft((d) => ({ ...d, published: v }))}
              />
              {t("published")}
            </label>
            <label className="flex items-center gap-2 text-sm font-bold">
              {t("sort")}
              <Input
                type="number"
                min={0}
                max={999}
                className="w-20"
                value={draft.sort}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, sort: Number(e.target.value) || 0 }))
                }
              />
            </label>
            <Button
              variant="gold"
              className="font-bold shadow-gold"
              disabled={saving}
              onClick={() => void create()}
            >
              {saving ? (
                <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="me-2 size-4" aria-hidden="true" />
              )}
              {t("create")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Existing slides */}
      {loading ? (
        <p className="flex items-center gap-2 py-10 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t("loading")}
        </p>
      ) : (
        rows.map((row) => (
          <Card key={row.id}>
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row">
              {row.image && (
                <img
                  src={row.image}
                  alt=""
                  className="h-24 w-40 shrink-0 rounded-input border border-border object-cover"
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="truncate font-bold">
                  {row.titleStartFa}{" "}
                  <span className="text-gold">{row.titleHighlightFa}</span>
                </p>
                <p className="truncate text-xs text-muted-foreground" dir="ltr">
                  {row.image || "—"} · sort {row.sort}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <label className="flex items-center gap-2 font-bold">
                    <Switch
                      checked={row.published}
                      onCheckedChange={(v) => void patch(row.id, { published: v })}
                    />
                    {t("published")}
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <Switch
                      checked={row.ctaVisible}
                      onCheckedChange={(v) => void patch(row.id, { ctaVisible: v })}
                    />
                    {t("ctaVisible")}
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <Switch
                      checked={row.textVisible}
                      onCheckedChange={(v) => void patch(row.id, { textVisible: v })}
                    />
                    {t("textVisible")}
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="font-bold text-destructive"
                    onClick={() => void remove(row.id)}
                  >
                    <Trash2 className="me-2 size-4" aria-hidden="true" />
                    {t("delete")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
