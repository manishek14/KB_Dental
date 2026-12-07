"use client";

import { useState } from "react";
import { CheckCheck, MessageSquare, Reply } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  PanelEmpty,
  PanelPageHeader,
} from "@/components/panel/panel-ui";
import { usePanelAction } from "@/lib/panel-api";
import type { PanelOverview } from "@/lib/panel-types";
import { cn } from "@/lib/utils";
import { panelDateTime, panelTimeAgo } from "@/lib/utils/panel-format";

export function MessagesView({ data }: { data: PanelOverview }) {
  const t = useTranslations("panel");
  const locale = useLocale();
  const action = usePanelAction();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const markRead = (id: string) => {
    action.mutate({ type: "message.read", id });
  };

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title={t("messages.title")}
        subtitle={t("messages.subtitle")}
      />

      {data.messages.length ? (
        <div className="mx-auto max-w-3xl space-y-3">
          {data.messages.map((msg) => {
            const expanded = expandedId === msg.id;
            const unread = !msg.isRead;
            return (
              <Card
                key={msg.id}
                className={cn(
                  "border transition-[border-color,box-shadow] duration-200 ease-smooth",
                  unread
                    ? "border-gold/40 bg-gold/5 shadow-gold"
                    : "border-border/60 bg-card/60"
                )}
              >
                <CardContent className="p-5">
                  <button
                    type="button"
                    data-mgb=""
                    className="w-full text-start"
                    onClick={() => {
                      setExpandedId(expanded ? null : msg.id);
                      if (unread) markRead(msg.id);
                    }}
                    aria-expanded={expanded}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2.5">
                        {unread && (
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 animate-pulse rounded-full bg-gold"
                          />
                        )}
                        <span
                          className={cn(
                            "text-base",
                            unread ? "font-black" : "font-bold"
                          )}
                        >
                          {msg.subject}
                        </span>
                        {unread && (
                          <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-black text-primary-dark">
                            {t("messages.unread")}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {panelTimeAgo(msg.createdAt, locale)}
                      </span>
                    </span>
                    <span className="mt-1.5 block text-xs text-muted-foreground">
                      {t("messages.sender")}: {msg.sender} ·{" "}
                      {panelDateTime(msg.createdAt, locale)}
                    </span>
                    <span
                      className={cn(
                        "mt-3 block text-sm leading-relaxed text-muted-foreground",
                        !expanded && "line-clamp-2"
                      )}
                    >
                      {msg.body}
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-4 flex flex-wrap gap-2.5 border-t border-border/60 pt-4">
                      {unread && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => markRead(msg.id)}
                        >
                          <CheckCheck className="me-2 size-4" aria-hidden="true" />
                          {t("messages.markRead")}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() => toast(t("messages.replyToast"))}
                      >
                        <Reply className="me-2 size-4" aria-hidden="true" />
                        {t("messages.reply")}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <PanelEmpty icon={MessageSquare} text={t("messages.empty")} />
      )}
    </div>
  );
}
