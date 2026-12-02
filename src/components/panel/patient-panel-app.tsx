"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Loader2, RefreshCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AppointmentsView,
} from "@/components/panel/views/appointments-view";
import { DashboardView } from "@/components/panel/views/dashboard-view";
import { InvoicesView } from "@/components/panel/views/invoices-view";
import { MessagesView } from "@/components/panel/views/messages-view";
import { ProfileView } from "@/components/panel/views/profile-view";
import { SettingsView } from "@/components/panel/views/settings-view";
import { SupportView } from "@/components/panel/views/support-view";
import { TreatmentView } from "@/components/panel/views/treatment-view";
import { PanelSidebarContent } from "@/components/panel/panel-sidebar";
import { PanelTopbar } from "@/components/panel/panel-topbar";
import { usePanelData } from "@/lib/panel-api";
import { usePanelStore, type PanelView } from "@/lib/panel-store";
import { panelNumber } from "@/lib/utils/panel-format";
import { cn } from "@/lib/utils";

/**
 * The full patient panel chrome (sidebar + topbar + views).
 * `overlay` = fixed full-screen layer over the homepage.
 * `page`    = standalone layout used by the /dashboard route.
 */
export function PatientPanelApp({ overlay = false }: { overlay?: boolean }) {
  const t = useTranslations("panel");
  const reduceMotion = useReducedMotion();
  const locale = useLocale();
  const router = useRouter();
  const view = usePanelStore((s) => s.view);
  const setView = usePanelStore((s) => s.setView);
  const closePanel = usePanelStore((s) => s.closePanel);
  const { data, isLoading, isError, refetch } = usePanelData();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const dir = getDirection(locale);

  const handleNavigate = (next: PanelView) => {
    setView(next);
    setDrawerOpen(false);
    if (overlay) {
      document
        .querySelector("#panel-scroll")
        ?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBackToSite = () => {
    if (overlay) {
      closePanel();
    } else {
      router.push("/");
    }
  };

  const handleBook = () => {
    if (overlay) {
      closePanel();
      window.setTimeout(() => {
        document
          .getElementById("appointment")
          ?.scrollIntoView({ behavior: "smooth" });
      }, 80);
    } else {
      router.push("/#appointment");
    }
  };

  const unread = data?.messages.filter((m) => !m.isRead).length ?? 0;
  const viewLabel = t(`nav.${view}`);

  return (
    <div
      className={cn(
        "flex bg-background text-foreground",
        overlay ? "h-full overflow-hidden" : "min-h-screen"
      )}
    >
      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-e border-border/60 bg-card/50 backdrop-blur-xl lg:flex">
        <PanelSidebarContent
          data={data}
          activeView={view}
          onSelect={handleNavigate}
          onBackToSite={handleBackToSite}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <PanelTopbar
          viewLabel={viewLabel}
          unread={unread}
          userName={data?.profile.fullName}
          onOpenSidebar={() => setDrawerOpen(true)}
          onNavigate={handleNavigate}
        />

        <main
          id="panel-scroll"
          className={cn(
            "flex-1",
            overlay ? "overflow-y-auto [scrollbar-width:thin]" : ""
          )}
        >
          <motion.div
            key={view}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0.15 : 0.22,
              ease: [0.4, 0, 0.2, 1],
            }}
            className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10"
          >
            {isLoading && <PanelLoading />}

            {isError && (
              <Card className="border-border/60 bg-card/70">
                <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
                  <p className="text-sm text-muted-foreground">
                    {t("common.error")}
                  </p>
                  <Button variant="outline" onClick={() => refetch()}>
                    <RefreshCcw className="me-2 size-4" aria-hidden="true" />
                    {t("common.retry")}
                  </Button>
                </CardContent>
              </Card>
            )}

            {data && (
              <>
                {view === "dashboard" && (
                  <DashboardView
                    data={data}
                    onNavigate={handleNavigate}
                    onBook={handleBook}
                    onBackToSite={handleBackToSite}
                  />
                )}
                {view === "appointments" && (
                  <AppointmentsView data={data} onBook={handleBook} />
                )}
                {view === "treatment" && <TreatmentView data={data} />}
                {view === "invoices" && <InvoicesView data={data} />}
                {view === "messages" && <MessagesView data={data} />}
                {view === "profile" && <ProfileView data={data} />}
                {view === "settings" && <SettingsView data={data} />}
                {view === "support" && <SupportView data={data} />}

                <footer className="mt-10 border-t border-border/60 py-6 text-center text-sm text-muted-foreground">
                  {t("dashboard.footer", {
                    year: panelNumber(new Date().getFullYear(), locale),
                  })}
                </footer>
              </>
            )}
          </motion.div>
        </main>
      </div>

      {/* Mobile drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side={dir === "rtl" ? "right" : "left"}
          className="w-72 gap-0 border-border/60 bg-card p-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{t("root")}</SheetTitle>
          </SheetHeader>
          <PanelSidebarContent
            data={data}
            activeView={view}
            onSelect={handleNavigate}
            onBackToSite={handleBackToSite}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PanelLoading() {
  const t = useTranslations("panel");
  return (
    <div className="space-y-6" aria-live="polite" aria-busy="true">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-gold" aria-hidden="true" />
        {t("common.loading")}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-card" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-card lg:col-span-2" />
        <Skeleton className="h-72 rounded-card" />
      </div>
    </div>
  );
}
