"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Loader2, RefreshCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { AppointmentForm } from "@/components/forms/appointment-form";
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
import { MobileGlassChrome } from "@/components/panel/mobile-glass-chrome";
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

  const handleNavigate = (next: PanelView) => {
    setView(next);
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

  /* Fix 3 — booking stays IN the panel: the previous handleBook left the
     panel for the public homepage booking section ("/#appointment"),
     dropping the user out of their session context. It now opens an
     in-panel dialog hosting the same booking form — navigation context
     stays inside the panel on both overlay and page routes. */
  const [bookOpen, setBookOpen] = useState(false);
  const handleBook = () => setBookOpen(true);

  const unread = data?.messages.filter((m) => !m.isRead).length ?? 0;
  const viewLabel = t(`nav.${view}`);

  return (
    <div
      className={cn(
        "flex bg-background text-foreground",
        overlay ? "h-full overflow-hidden" : "min-h-screen"
      )}
      style={
        {
          /* Glisse Liquid Glass theme: brand accent + gold switches. */
          "--lg-fill": "var(--primary)",
          "--lg-on": "var(--gold)",
        } as React.CSSProperties
      }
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
          onNavigate={handleNavigate}
        />

        <main
          id="panel-scroll"
          data-glisse-backdrop=""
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
            className="mx-auto w-full max-w-6xl px-4 pt-24 pb-32 sm:px-6 sm:pt-24 lg:pt-10 lg:pb-10"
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

      {/* Mobile glass chrome (Glisse Liquid Glass) — hidden on lg+. */}
      <MobileGlassChrome
        viewLabel={viewLabel}
        userName={data?.profile.fullName}
        unread={unread}
        activeView={view}
        onSelect={handleNavigate}
        onBackToSite={handleBackToSite}
        onBook={handleBook}
      />

      {/* Fix 3 — in-panel booking dialog (reuses the public booking form
          component, so the Orchard contract stays identical). */}
      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-card sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("appointments.new")}</DialogTitle>
            <DialogDescription>{t("appointments.subtitle")}</DialogDescription>
          </DialogHeader>
          <AppointmentForm />
        </DialogContent>
      </Dialog>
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
