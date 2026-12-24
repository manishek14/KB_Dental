"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Images,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * Owner round §6 — WordPress-like news media picker (replaces the old
 * `/images/news-1.png` path dropdown):
 *
 *  - Drag-and-drop + file-picker upload zone (multi-file, order = selection
 *    order), first uploaded image is the COVER / primary.
 *  - Remaining images build the ordered gallery rendered as a slider on the
 *    public news detail page.
 *  - Media library drawer: previously uploaded site media, click to add,
 *    drag (or arrow buttons) to reorder, persisted via imagesJson on save.
 *
 * Uploads go to the admin-guarded /api/admin/media route (server-generated
 * filenames, 8 MB ceiling, image mimes only) and are served from
 * /api/media/<file>. Glass/gold styling follows the admin surface language.
 */

type MediaAssetView = {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

const MAX_IMAGES = 16;

/** Owner round 7 §6/§7 — the picker also serves the doctor's single cover
    image and the gallery's video slot: `accept` narrows the file filter and
    the library listing, `max` caps the selection (1 for single slots). */
export type MediaPickerAccept = "image" | "video";

export function NewsMediaPicker({
  value,
  onChange,
  accept = "image",
  max,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  accept?: MediaPickerAccept;
  max?: number;
}) {
  const t = useTranslations("admin.editor.media");
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [library, setLibrary] = useState<MediaAssetView[] | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(false);
  // index currently being dragged (HTML5 DnD reorder of the ordered list)
  const dragIndex = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The upload loop closes over the latest committed list without
  // re-subscribing to the whole render (sequential appends).
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const effectiveMax = max ?? MAX_IMAGES;
  const matchesAccept = useCallback(
    (file: File) =>
      accept === "video"
        ? file.type === "video/mp4" || file.type === "video/webm"
        : file.type.startsWith("image/"),
    [accept]
  );

  const full = value.length >= effectiveMax;

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(matchesAccept);
      if (!list.length) {
        toast.error(t("unsupportedType"));
        return;
      }
      if (full) {
        toast.error(t("maxImages", { n: effectiveMax }));
        return;
      }
      setUploading((n) => n + list.length);
      // Accumulate locally: two uploads inside one loop must never depend on
      // when the parent's re-render commits the previous append.
      let acc = [...valueRef.current];
      for (const file of list) {
        try {
          const body = new FormData();
          body.append("file", file);
          const res = await fetch("/api/admin/media", {
            method: "POST",
            body,
          });
          const json = (await res.json().catch(() => null)) as {
            ok?: boolean;
            data?: MediaAssetView;
          } | null;
          if (!res.ok || !json?.ok || !json.data) throw new Error();
          acc = [...acc, json.data.url];
          onChange(acc);
        } catch {
          toast.error(t("uploadFailed"));
        } finally {
          setUploading((n) => Math.max(0, n - 1));
        }
      }
    },
    [onChange, t, full, matchesAccept, effectiveMax]
  );

  const openLibrary = () => {
    setLibraryOpen(true);
    if (library !== null || libraryLoading) return;
    setLibraryLoading(true);
    fetch("/api/admin/media")
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((payload: { data?: MediaAssetView[] }) =>
        setLibrary(Array.isArray(payload?.data) ? payload.data : [])
      )
      .catch(() => setLibrary([]))
      .finally(() => setLibraryLoading(false));
  };

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    const next = [...value];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  const addToGallery = (url: string) => {
    if (value.includes(url)) return;
    if (value.length >= effectiveMax) {
      toast.error(t("maxImages", { n: effectiveMax }));
      return;
    }
    onChange([...value, url]);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Dropzone — glass surface, drag+click, order = selection order */}
      <div
        role="button"
        tabIndex={0}
        aria-label={t("dropzone")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border/70 bg-card/50 p-6 text-center backdrop-blur-sm transition-[border-color,background-color,box-shadow] duration-300 ease-smooth",
          "hover:border-gold/50 hover:bg-gold/5",
          dragActive &&
            "border-gold bg-gold/10 shadow-gold ring-1 ring-gold/40",
          uploading > 0 && "pointer-events-none opacity-70"
        )}
      >
        {uploading > 0 ? (
          <Loader2 className="size-6 animate-spin text-gold" aria-hidden="true" />
        ) : (
          <UploadCloud className="size-6 text-gold" aria-hidden="true" />
        )}
        <p className="text-sm font-bold">
          {uploading > 0
            ? t("uploading", { n: uploading })
            : t("dropzone")}
        </p>
        <p className="text-xs text-muted-foreground">{t("dropzoneHint")}</p>
        <input
          ref={inputRef}
          type="file"
          accept={accept === "video" ? "video/mp4,video/webm" : "image/*"}
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void uploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={openLibrary}>
          <Images className="me-2 size-4 text-gold" aria-hidden="true" />
          {t("addFromLibrary")}
        </Button>
        {value.length > 1 && (
          <p className="text-xs text-muted-foreground">{t("reorderHint")}</p>
        )}
      </div>

      {/* Ordered list — first = cover (public detail hero), rest = gallery */}
      {value.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {value.map((url, i) => (
            <li
              key={`${url}-${i}`}
              draggable
              onDragStart={() => {
                dragIndex.current = i;
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex.current !== null) reorder(dragIndex.current, i);
                dragIndex.current = null;
              }}
              onDragEnd={() => {
                dragIndex.current = null;
              }}
              className={cn(
                "group relative overflow-hidden rounded-card border border-border/70 bg-card/60 shadow-card",
                i === 0 && "border-gold/60"
              )}
            >
              <div className="relative aspect-[16/10]">
                {accept === "video" ? (
                  <video
                    src={url}
                    className="size-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                  />
                ) : (
                  <Image
                    src={url}
                    alt={t("mediaAlt", { n: i + 1 })}
                    fill
                    sizes="(max-width: 640px) 50vw, 220px"
                    className="object-cover"
                  />
                )}
                <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/80 px-2.5 py-0.5 text-[11px] font-bold text-gold ring-1 ring-gold/40 backdrop-blur-sm">
                  <GripVertical className="size-3" aria-hidden="true" />
                  {i === 0 ? t("coverBadge") : `#${i + 1}`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 border-t border-border/60 px-2 py-1.5">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={t("moveUp")}
                    disabled={i === 0}
                    onClick={() => reorder(i, i - 1)}
                    className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-gold disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("moveDown")}
                    disabled={i === value.length - 1}
                    onClick={() => reorder(i, i + 1)}
                    className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-gold disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  aria-label={t("removeImage")}
                  onClick={() => onChange(value.filter((_, idx) => idx !== i))}
                  className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Media library drawer — previously uploaded site media (CMS-like) */}
      <Sheet open={libraryOpen} onOpenChange={setLibraryOpen}>
        <SheetContent side="left" className="flex w-80 flex-col gap-4 sm:w-96">
          <SheetHeader className="pb-0">
            <SheetTitle className="text-base font-black">
              {t("libraryTitle")}
            </SheetTitle>
          </SheetHeader>
          <div className="max-h-[70dvh] flex-1 overflow-y-auto pe-1">
            {libraryLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="size-5 animate-spin text-gold" aria-hidden="true" />
              </div>
            ) : !library?.length ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {t("libraryEmpty")}
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-3">
                {library
                  .filter((asset) =>
                    accept === "video"
                      ? asset.mimeType.startsWith("video/")
                      : asset.mimeType.startsWith("image/")
                  )
                  .map((asset) => {
                  const inGallery = value.includes(asset.url);
                  return (
                    <li key={asset.id}>
                      <button
                        type="button"
                        onClick={() => addToGallery(asset.url)}
                        aria-pressed={inGallery}
                        className={cn(
                          "group relative block w-full overflow-hidden rounded-card border border-border/70 transition-[border-color,box-shadow,transform] duration-200 ease-smooth hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-gold",
                          inGallery && "border-gold ring-1 ring-gold/50"
                        )}
                      >
                        <div className="relative aspect-square">
                          {accept === "video" ? (
                            <video
                              src={asset.url}
                              className="size-full object-cover"
                              muted
                              playsInline
                              preload="metadata"
                            />
                          ) : (
                            <Image
                              src={asset.url}
                              alt={asset.filename}
                              fill
                              sizes="160px"
                              className="object-cover"
                            />
                          )}
                          {inGallery && (
                            <span className="absolute inset-0 flex items-center justify-center bg-gold/25 text-xs font-black text-gold backdrop-blur-[2px]">
                              {t("inGallery")}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
