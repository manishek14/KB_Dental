"use client";

import { Bell, Menu } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { PanelView } from "@/lib/panel-store";
import { panelNumber } from "@/lib/utils/panel-format";

export function PanelTopbar({
  viewLabel,
  unread,
  userName,
  onOpenSidebar,
  onNavigate,
}: {
  viewLabel: string;
  unread: number;
  userName?: string;
  onOpenSidebar: () => void;
  onNavigate: (view: PanelView) => void;
}) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const initial = userName ? userName.trim()[0] : "ب";

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onOpenSidebar}
          aria-label={t("openMenu")}
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink
                aria-label={t("root")}
                className="cursor-pointer text-muted-foreground"
                onClick={() => onNavigate("dashboard")}
              >
                {t("root")}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="font-bold text-gold">
                {viewLabel}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          onClick={() => onNavigate("messages")}
          aria-label={t("notifications")}
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute end-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-gold text-[10px] font-black text-primary-dark">
              {panelNumber(unread, locale)}
            </span>
          )}
        </Button>
        <button
          type="button"
          onClick={() => onNavigate("profile")}
          className="flex items-center gap-2.5 rounded-full border border-border/60 bg-card/60 py-1.5 pe-4 ps-1.5 transition-[border-color,box-shadow] duration-200 ease-smooth hover:border-gold/50 hover:shadow-gold"
          aria-label={t("account")}
        >
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-linear-to-br from-gold to-gold-soft text-sm font-black text-primary-dark ring-1 ring-gold/40"
          >
            {initial}
          </span>
          <span className="hidden text-sm font-bold sm:block">{userName}</span>
        </button>
      </div>
    </header>
  );
}
