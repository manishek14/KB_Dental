import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  ExternalLink,
  Images,
  Inbox,
  Newspaper,
  Plus,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { desc, eq } from "drizzle-orm";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/routing";
import { db } from "@/lib/db";
import { contactMessage, contentArticle, contentGallery } from "@/db/schema";
import {
  getOrchardAdminDoctors,
  getOrchardAdminServices,
  getOrchardSummary,
} from "@/lib/orchard";
import { formatDate } from "@/lib/utils/format-date";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "admin.dashboard" });
  const ts = await getTranslations({ locale, namespace: "admin.system" });
  const dir = getDirection(locale);
  const ForwardIcon = dir === "rtl" ? ArrowLeft : ArrowRight;
  const numberFormat = new Intl.NumberFormat(locale);

  const [
    newsCount,
    galleryCount,
    messagesCount,
    unreadCount,
    newsPublished,
    galleryPublished,
    recentMessages,
    orchardServices,
    orchardDoctors,
    orchard,
  ] = await Promise.all([
    db.$count(contentArticle),
    db.$count(contentGallery),
    db.$count(contactMessage),
    db.$count(contactMessage, eq(contactMessage.isRead, false)),
    db.$count(contentArticle, eq(contentArticle.published, true)),
    db.$count(contentGallery, eq(contentGallery.published, true)),
    db
      .select()
      .from(contactMessage)
      .orderBy(desc(contactMessage.createdAt))
      .limit(4),
    // Audit §3: services/doctors counters come from the SAME Orchard admin
    // lists (drafts included) the admin panel and booking form use — never
    // from a second local copy of clinic content.
    getOrchardAdminServices(),
    getOrchardAdminDoctors(),
    getOrchardSummary(),
  ]);

  const servicesCount = orchardServices.services.length;
  const doctorsCount = orchardDoctors.doctors.length;
  const servicesPublished = orchardServices.services.filter(
    (service) => service.published
  ).length;
  const doctorsPublished = orchardDoctors.doctors.filter(
    (doctor) => doctor.published
  ).length;

  const stats: {
    key: string;
    href: string;
    icon: LucideIcon;
    count: number;
    hint: string;
  }[] = [
    {
      key: "services",
      href: "/admin/services",
      icon: Sparkles,
      count: servicesCount,
      hint: t("publishedHint", { count: numberFormat.format(servicesPublished) }),
    },
    {
      key: "doctors",
      href: "/admin/doctors",
      icon: Stethoscope,
      count: doctorsCount,
      hint: t("publishedHint", { count: numberFormat.format(doctorsPublished) }),
    },
    {
      key: "news",
      href: "/admin/news",
      icon: Newspaper,
      count: newsCount,
      hint: t("publishedHint", { count: numberFormat.format(newsPublished) }),
    },
    {
      key: "gallery",
      href: "/admin/gallery",
      icon: Images,
      count: galleryCount,
      hint: t("publishedHint", { count: numberFormat.format(galleryPublished) }),
    },
    {
      key: "messages",
      href: "/admin/messages",
      icon: Inbox,
      count: unreadCount,
      hint: t("itemsHint", { count: numberFormat.format(messagesCount) }),
    },
  ];

  const quickActions = [
    { href: "/admin/services/new", label: t("quick.newService"), icon: Sparkles },
    { href: "/admin/doctors/new", label: t("quick.newDoctor"), icon: Stethoscope },
    { href: "/admin/news/new", label: t("quick.newArticle"), icon: Newspaper },
    { href: "/admin/gallery/new", label: t("quick.newGallery"), icon: Images },
  ];

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      {/* Stat cards */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.key}
              href={stat.href}
              // data-slot="card" hooks the raw stat tiles into the shared
              // glass card treatment (globals.css) — frosted glass with rim,
              // never an opaque slab, matching the Card-based tiles below.
              data-slot="card"
              className="group flex flex-col gap-3 rounded-card border border-border/70 bg-card p-6 shadow-card transition-[transform,border-color,box-shadow] duration-300 ease-smooth hover:-translate-y-1 hover:border-gold/50 hover:shadow-gold-lg"
            >
              <span className="flex size-11 items-center justify-center rounded-card bg-linear-to-br from-gold/20 via-gold/10 to-transparent ring-1 ring-gold/30 transition-[background-color] duration-300 ease-smooth group-hover:bg-gold">
                <Icon
                  strokeWidth={1.5}
                  className="size-5 text-gold transition-colors duration-300 ease-smooth group-hover:text-gold-contrast"
                  aria-hidden="true"
                />
              </span>
              <p className="text-3xl font-black tracking-tight text-gold">
                {numberFormat.format(stat.count)}
              </p>
              <div className="flex flex-col gap-0.5">
                <p className="font-bold">{t(`stats.${stat.key}`)}</p>
                <p className="text-xs text-muted-foreground">{stat.hint}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Quick actions + system status */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-extrabold">
              {t("quick.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Button
                  key={action.href}
                  asChild
                  variant="outline"
                  className="h-auto justify-start py-3.5 font-bold hover:border-gold/50 hover:text-gold"
                >
                  <Link href={action.href}>
                    <span className="flex size-8 items-center justify-center rounded-input bg-gold/10 ring-1 ring-gold/30">
                      <Icon className="size-4 text-gold" aria-hidden="true" />
                    </span>
                    <span className="ms-1">{action.label}</span>
                    <ForwardIcon className="ms-auto size-4 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </Button>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-extrabold">
              {ts("title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("orchard")}</span>
              <span dir="ltr" className="font-bold text-gold">
                Orchard Core
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("version")}</span>
              <span dir="ltr" className="font-bold">
                {orchard.version}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("status")}</span>
              {orchard.connected ? (
                <span className="flex items-center gap-2 font-bold">
                  <span aria-hidden="true" className="relative flex size-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-gold" />
                  </span>
                  {ts("connected")}
                </span>
              ) : (
                <Badge variant="outline" className="border-destructive/50 text-destructive">
                  {ts("disconnected")}
                </Badge>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("appointments")}</span>
              <span className="font-bold">{numberFormat.format(orchard.appointmentsTotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("pendingAppointments")}</span>
              {orchard.appointmentsPending > 0 ? (
                <Badge className="bg-gold text-gold-contrast hover:bg-gold">
                  {numberFormat.format(orchard.appointmentsPending)}
                </Badge>
              ) : (
                <span className="font-bold">{numberFormat.format(0)}</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("openTickets")}</span>
              <span className="font-bold">{numberFormat.format(orchard.ticketsOpen)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{ts("unpaidInvoices")}</span>
              <span className="font-bold">{numberFormat.format(orchard.invoicesUnpaid)}</span>
            </div>
            <Button
              asChild
              variant="gold"
              className="mt-1 h-10 w-full font-bold"
            >
              <a href="/orchard/Admin" target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                {ts("openOrchardAdmin")}
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent messages */}
      <Card className="mt-8">
        <CardHeader className="flex-row items-center justify-between pb-4">
          <CardTitle className="text-lg font-extrabold">
            {t("recent.title")}
          </CardTitle>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="gap-1.5 font-bold text-gold hover:text-gold-soft"
          >
            <Link href="/admin/messages">
              {t("recent.viewAll")}
              <ForwardIcon className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {recentMessages.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("recent.empty")}
            </p>
          ) : (
            recentMessages.map((message) => (
              <Link
                key={message.id}
                href="/admin/messages"
                className="flex items-center gap-3 rounded-input border border-border/60 bg-muted/30 px-4 py-3 transition-[border-color,background-color] duration-300 ease-smooth hover:border-gold/40 hover:bg-muted/60"
              >
                <span
                  aria-hidden="true"
                  className={
                    message.isRead
                      ? "size-2 shrink-0 rounded-full bg-border"
                      : "size-2 shrink-0 rounded-full bg-gold shadow-gold"
                  }
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-bold">{message.name}</span>
                  <span className="text-muted-foreground">
                    {" — "}
                    {message.subject}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDate(message.createdAt, locale)}
                </span>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </>
  );
}
