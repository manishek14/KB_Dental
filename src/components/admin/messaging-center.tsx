"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Check,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  Send,
  Languages,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IosSwitch } from "@/components/ui/ios-switch";
import { cn } from "@/lib/utils";

/**
 * Owner round §13 — admin messaging center «ارسال پیام»: three tabs
 * (ایمیل | پیامک | اعلان) over ONE recipient source (the real Orchard
 * accounts), with two shared writing assists on every message body:
 *
 *  - ghalatyab (github.com/mallahyari/ghalatyab) — the Persian spell-check
 *    FONT: in Persian UI the message textareas render with Ghalatyab Notes,
 *    which underlines common Persian mistakes with small green corrections
 *    as the admin types (never forced on en/ar — the font only knows
 *    Persian; @font-face lives in globals.css, OFL licence bundled).
 *
 *  - «ترجمه خودکار» — the existing OpenRouter translate route (fail-soft
 *    toast when the key is missing; never a fake translation) producing
 *    reference EN/AR renders of the body the admin can copy from.
 *
 * Channel gates (never simulated): email sends only when the SMTP_* env
 * slots are configured (send disabled + hint until then), SMS only when the
 * clinic sms.ir key AND the SMSIR_SEND_LINE bulk line are set — before the
 * first email send a Persian Google-sender best-practices checklist must be
 * acknowledged; the SMS tab opens a compliance popup about sms.ir bulk
 * rules. Notifications deliver into each patient's panel Messages tab.
 */

interface Recipient {
  userId: string;
  userName: string;
  email: string | null;
  phoneNumber?: string | null;
}

interface ChannelStatus {
  smtpReady: boolean;
  smtpFrom: string | null;
  smsReady: boolean;
  smsApiKeyPresent: boolean;
  smsSendLinePresent: boolean;
  notifyReady: boolean;
}

function RecipientPicker({
  users,
  selected,
  onChange,
  loading,
  error,
}: {
  users: Recipient[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  loading: boolean;
  error: boolean;
}) {
  const t = useTranslations("admin.messaging");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.userName.toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.phoneNumber ?? "").includes(q),
    );
  }, [users, query]);

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="text-sm font-bold">{t("recipientsLabel")}</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-gold"
          onClick={() => onChange(new Set(users.map((u) => u.userId)))}
        >
          {t("selectAll")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange(new Set())}
        >
          {t("clearAll")}
        </Button>
        <span className="ms-auto text-xs text-muted-foreground">
          {t("selectedCount", { n: selected.size })}
        </span>
      </div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="ps-10"
          aria-label={t("searchPlaceholder")}
        />
      </div>
      {loading ? (
        <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t("loadingUsers")}
        </p>
      ) : error ? (
        <p className="p-3 text-sm text-destructive">{t("usersUnavailable")}</p>
      ) : users.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">{t("noUsers")}</p>
      ) : (
        <div className="max-h-64 overflow-y-auto rounded-input border border-border/70 bg-card/50 p-1">
          {filtered.map((user) => {
            const isSelected = selected.has(user.userId);
            return (
              <button
                key={user.userId}
                type="button"
                onClick={() => toggle(user.userId)}
                aria-pressed={isSelected}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-input px-2.5 py-2 text-start transition-colors",
                  isSelected
                    ? "bg-gold/15 text-foreground"
                    : "text-foreground/85 hover:bg-gold/10",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-input border",
                    isSelected
                      ? "border-gold bg-gold text-gold-contrast"
                      : "border-border/70",
                  )}
                  aria-hidden="true"
                >
                  {isSelected ? <Check className="size-3.5" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {user.userName}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground" dir="ltr">
                    {user.phoneNumber ?? "—"} · {user.email ?? "—"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Message body composer with the two shared assists (ghalatyab + translate). */
function BodyComposer({
  value,
  onChange,
  placeholder,
  rows = 6,
  maxLength,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
}) {
  const locale = useLocale();
  const t = useTranslations("admin.messaging");
  const [translating, setTranslating] = useState(false);
  const [translations, setTranslations] = useState<{
    en: string;
    ar: string;
  } | null>(null);

  // ghalatyab ONLY for Persian UI: the font's rules are Persian-only and the
  // owner requires it never forced on en/ar. The Notes cut needs generous
  // line height for the small green corrections under the baseline.
  const persianUi = locale === "fa";

  const autoTranslate = async () => {
    if (translating || !value.trim()) {
      if (!value.trim()) toast.error(t("translateEmpty"));
      return;
    }
    setTranslating(true);
    try {
      const response = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceLocale: "fa", fields: { body: value } }),
      });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        data?: Record<string, Record<string, string>>;
      } | null;
      if (response.ok && json?.ok && json.data) {
        setTranslations({
          en: json.data.en?.body ?? "",
          ar: json.data.ar?.body ?? "",
        });
      } else {
        const code = json?.error ?? "MODEL_FAILED";
        toast.error(
          code === "RATE_LIMITED"
            ? t("translateRate")
            : code === "KEY_MISSING"
              ? t("translateNoKey")
              : t("translateFailed"),
        );
      }
    } catch {
      toast.error(t("translateFailed"));
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        dir={persianUi ? "rtl" : "ltr"}
        style={
          persianUi
            ? {
                fontFamily: "'Ghalatyab Notes', Vazirmatn, sans-serif",
                lineHeight: 2.2,
              }
            : undefined
        }
        className="resize-y"
        aria-label={placeholder}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void autoTranslate()}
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
        {persianUi ? (
          <span className="text-xs text-muted-foreground">{t("ghalatyabHint")}</span>
        ) : null}
        {maxLength ? (
          <span className="ms-auto text-xs tabular-nums text-muted-foreground" dir="ltr">
            {value.length}/{maxLength}
          </span>
        ) : null}
      </div>
      {translations ? (
        <div className="grid gap-2 rounded-input border border-gold/25 bg-gold/[0.04] p-3 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              English
            </p>
            <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-sm" dir="ltr">
              {translations.en || "—"}
            </p>
          </div>
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              العربية
            </p>
            <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-sm" dir="rtl">
              {translations.ar || "—"}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MessagingCenter() {
  const t = useTranslations("admin.messaging");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [users, setUsers] = useState<Recipient[] | null>(null);
  const [usersError, setUsersError] = useState(false);
  const [status, setStatus] = useState<ChannelStatus | null>(null);

  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailHtml, setEmailHtml] = useState(false);
  const [smsBody, setSmsBody] = useState("");
  const [notifySubject, setNotifySubject] = useState("");
  const [notifyBody, setNotifyBody] = useState("");

  const [sending, setSending] = useState<"email" | "sms" | "notify" | null>(null);
  const [emailChecklistOpen, setEmailChecklistOpen] = useState(false);
  const [smsRulesOpen, setSmsRulesOpen] = useState(false);

  // Load the recipient list + channel readiness once.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/clinic/linkable-users", {
          cache: "no-store",
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: Recipient[];
        } | null;
        if (!cancelled) {
          if (json?.ok && Array.isArray(json.data)) setUsers(json.data);
          else setUsersError(true);
        }
      } catch {
        if (!cancelled) setUsersError(true);
      }
    })();
    void (async () => {
      try {
        const res = await fetch("/api/admin/messaging/status", {
          cache: "no-store",
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: ChannelStatus;
        } | null;
        if (!cancelled && json?.ok && json.data) setStatus(json.data);
      } catch {
        // status stays null — every channel renders as not-configured,
        // which is the safe default (send buttons stay disabled).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const post = async (
    channel: "email" | "sms" | "notify",
    payload: Record<string, unknown>,
  ): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> => {
    setSending(channel);
    try {
      const res = await fetch(`/api/admin/messaging/${channel}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: Record<string, unknown>;
        error?: string;
      } | null;
      return { ok: res.ok && Boolean(json?.ok), data: json?.data, error: json?.error };
    } catch {
      return { ok: false, error: "MESSAGING_SEND_FAILED" };
    } finally {
      setSending(null);
    }
  };

  const sendEmail = async () => {
    const result = await post("email", {
      userIds: [...selected],
      subject: emailSubject,
      body: emailBody,
      bodyIsHtml: emailHtml,
    });
    if (result.ok) {
      toast.success(
        t("resultSent", { n: Number(result.data?.sentCount ?? 0) }),
      );
    } else {
      toast.error(t(`errors.${result.error ?? "MESSAGING_SEND_FAILED"}`));
    }
  };

  const sendSms = async () => {
    const result = await post("sms", {
      userIds: [...selected],
      bodyText: smsBody,
    });
    if (result.ok) {
      toast.success(t("resultSent", { n: Number(result.data?.sentCount ?? 0) }));
    } else {
      toast.error(t(`errors.${result.error ?? "MESSAGING_SEND_FAILED"}`));
    }
  };

  const sendNotify = async () => {
    const result = await post("notify", {
      userIds: [...selected],
      subject: notifySubject,
      body: notifyBody,
    });
    // Owner round §1 — REAL counts, honest statuses: full / partial / failed
    // are rendered differently. A partial send is NEVER toasted as success.
    const status = String(result.data?.status ?? "");
    const counts = {
      delivered: Number(result.data?.delivered ?? 0),
      failedCount: Number(result.data?.failedCount ?? 0),
      skippedCount: Number(result.data?.skippedCount ?? 0),
    };
    if (status === "full") {
      toast.success(t("resultNotified", { n: counts.delivered }));
    } else if (status === "partial") {
      toast.warning(t("resultNotifiedPartial", counts));
    } else if (status === "failed") {
      toast.error(t("resultNotifiedFailed", counts));
    } else {
      toast.error(t(`errors.${result.error ?? "MESSAGING_SEND_FAILED"}`));
    }
  };

  const selectedIds = [...selected];
  const emailReady = Boolean(status?.smtpReady);
  const smsReady = Boolean(status?.smsReady);

  const checklistItems = t.raw("emailChecklist") as string[];
  const smsRules = t.raw("smsRules") as string[];

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardContent className="p-4 sm:p-6">
          <RecipientPicker
            users={users ?? []}
            selected={selected}
            onChange={setSelected}
            loading={users === null && !usersError}
            error={usersError}
          />
        </CardContent>
      </Card>

      <Tabs defaultValue="email" dir={locale === "fa" ? "rtl" : "ltr"}>
        <TabsList className="grid w-full max-w-md grid-cols-3">
          <TabsTrigger value="email">
            <Mail className="me-1.5 size-4" aria-hidden="true" />
            {t("tabEmail")}
          </TabsTrigger>
          <TabsTrigger value="sms">
            <MessageSquare className="me-1.5 size-4" aria-hidden="true" />
            {t("tabSms")}
          </TabsTrigger>
          <TabsTrigger value="notify">
            <Bell className="me-1.5 size-4" aria-hidden="true" />
            {t("tabNotify")}
          </TabsTrigger>
        </TabsList>

        {/* ─── Email ─── */}
        <TabsContent value="email" className="mt-4">
          <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex flex-col gap-2">
                <Label htmlFor="msg-email-subject">{t("subject")}</Label>
                <Input
                  id="msg-email-subject"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder={t("emailSubjectPlaceholder")}
                  maxLength={200}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="msg-email-body">{t("body")}</Label>
                <BodyComposer
                  value={emailBody}
                  onChange={setEmailBody}
                  placeholder={t("emailBodyPlaceholder")}
                  rows={7}
                />
              </div>
              <div className="flex items-center gap-3 rounded-input border border-border/70 bg-card/40 p-3">
                <IosSwitch
                  checked={emailHtml}
                  onCheckedChange={setEmailHtml}
                  ariaLabel={t("htmlMode")}
                />
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="msg-email-html">{t("htmlMode")}</Label>
                  <p className="text-xs text-muted-foreground">{t("htmlModeHint")}</p>
                </div>
              </div>
              {!emailReady ? (
                <p role="status" className="rounded-input border border-dashed border-gold/40 bg-gold/[0.05] p-3 text-xs leading-relaxed text-muted-foreground">
                  {t("emailDisabledHint")}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground" dir="ltr">
                  {t("smtpReadyFrom", { from: status?.smtpFrom ?? "" })}
                </p>
              )}
              <Button
                type="button"
                variant="gold"
                className="w-full font-bold sm:w-auto"
                disabled={
                  !emailReady ||
                  selected.size === 0 ||
                  !emailSubject.trim() ||
                  !emailBody.trim() ||
                  sending !== null
                }
                onClick={() => setEmailChecklistOpen(true)}
              >
                {sending === "email" ? (
                  <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="me-2 size-4" aria-hidden="true" />
                )}
                {sending === "email" ? t("sending") : t("sendEmail")}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── SMS ─── */}
        <TabsContent value="sms" className="mt-4">
          <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex flex-col gap-2">
                <Label htmlFor="msg-sms-body">{t("body")}</Label>
                <BodyComposer
                  value={smsBody}
                  onChange={setSmsBody}
                  placeholder={t("smsBodyPlaceholder")}
                  rows={4}
                  maxLength={600}
                />
              </div>
              {!smsReady ? (
                <p role="status" className="rounded-input border border-dashed border-gold/40 bg-gold/[0.05] p-3 text-xs leading-relaxed text-muted-foreground">
                  {status && !status.smsApiKeyPresent
                    ? t("smsMissingKey")
                    : t("smsMissingLine")}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">{t("smsReadyHint")}</p>
              )}
              <Button
                type="button"
                variant="gold"
                className="w-full font-bold sm:w-auto"
                disabled={
                  !smsReady ||
                  selected.size === 0 ||
                  !smsBody.trim() ||
                  sending !== null
                }
                onClick={() => setSmsRulesOpen(true)}
              >
                {sending === "sms" ? (
                  <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="me-2 size-4" aria-hidden="true" />
                )}
                {sending === "sms" ? t("sending") : t("sendSms")}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Notifications ─── */}
        <TabsContent value="notify" className="mt-4">
          <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex flex-col gap-2">
                <Label htmlFor="msg-notify-subject">{t("subject")}</Label>
                <Input
                  id="msg-notify-subject"
                  value={notifySubject}
                  onChange={(e) => setNotifySubject(e.target.value)}
                  placeholder={t("notifySubjectPlaceholder")}
                  maxLength={120}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="msg-notify-body">{t("body")}</Label>
                <BodyComposer
                  value={notifyBody}
                  onChange={setNotifyBody}
                  placeholder={t("notifyBodyPlaceholder")}
                  rows={5}
                />
              </div>
              <p className="text-xs text-muted-foreground">{t("notifyHint")}</p>
              <Button
                type="button"
                variant="gold"
                className="w-full font-bold sm:w-auto"
                disabled={
                  selected.size === 0 ||
                  !notifySubject.trim() ||
                  !notifyBody.trim() ||
                  sending !== null
                }
                onClick={() => void sendNotify()}
              >
                {sending === "notify" ? (
                  <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Bell className="me-2 size-4" aria-hidden="true" />
                )}
                {sending === "notify" ? t("sending") : t("sendNotify")}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Google-sender best-practices checklist (Persian, before first email
          send each session — the acknowledge button unlocks the real send). */}
      <Dialog open={emailChecklistOpen} onOpenChange={setEmailChecklistOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("emailChecklistTitle")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("emailChecklistTitle")}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2.5 text-sm leading-relaxed">
            {checklistItems.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <DialogFooter className="mt-2 flex-row gap-2">
            <Button variant="outline" onClick={() => setEmailChecklistOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button
              variant="gold"
              onClick={() => {
                setEmailChecklistOpen(false);
                void sendEmail();
              }}
            >
              {t("acknowledgeSend")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* sms.ir compliance popup (bulk/marketing rules) — acknowledged before
          the real send; never a substitute for reading sms.ir's panel. */}
      <Dialog open={smsRulesOpen} onOpenChange={setSmsRulesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("smsRulesTitle")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("smsRulesTitle")}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2.5 text-sm leading-relaxed">
            {smsRules.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <DialogFooter className="mt-2 flex-row gap-2">
            <Button variant="outline" onClick={() => setSmsRulesOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button
              variant="gold"
              onClick={() => {
                setSmsRulesOpen(false);
                void sendSms();
              }}
            >
              {t("acknowledgeSend")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
