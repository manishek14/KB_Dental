"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { IosSwitch } from "@/components/ui/ios-switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * Inline row actions for admin content tables:
 * publish toggle, edit link and confirmable delete.
 */
export function RowActions({
  entity,
  id,
  published,
  editHref,
  canPublish = true,
}: {
  entity: string;
  id: string;
  published?: boolean;
  editHref?: string;
  canPublish?: boolean;
}) {
  const t = useTranslations("admin.list");
  const tc = useTranslations("common");
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function togglePublish(next: boolean) {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/${entity}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: next }),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      router.refresh();
    } catch {
      toast.error(t("publishFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/${entity}/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      toast.success(t("deletedToast"));
      router.refresh();
    } catch {
      toast.error(t("deleteFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center justify-end gap-2">
      {canPublish ? (
        /* Owner §5 — real iOS-size switch (51×31, gold ON) in the admin list. */
        <IosSwitch
          checked={published ?? false}
          disabled={busy}
          onCheckedChange={togglePublish}
          ariaLabel={t("published")}
        />
      ) : null}
      {editHref ? (
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground hover:text-gold"
          aria-label={t("edit")}
        >
          <Link href={editHref}>
            <Pencil className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            className="size-8 text-muted-foreground hover:text-destructive"
            aria-label={t("delete")}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="size-4" aria-hidden="true" />
            )}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteConfirmBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove} variant="destructive">
              {t("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
