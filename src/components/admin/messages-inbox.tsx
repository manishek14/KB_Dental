"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  Loader2,
  Mail,
  MailOpen,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type MessageView = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  subject: string;
  body: string;
  isRead: boolean;
  dateLabel: string;
};

/**
 * Admin inbox for contact-form submissions with view / mark-read / delete.
 */
export function MessagesInbox({ messages }: { messages: MessageView[] }) {
  const t = useTranslations("admin.messages");
  const tc = useTranslations("admin.list");
  const router = useRouter();
  const [selected, setSelected] = useState<MessageView | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function markRead(id: string) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRead: true }),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      router.refresh();
      setSelected((prev) => (prev && prev.id === id ? { ...prev, isRead: true } : prev));
    } catch {
      toast.error(tc("publishFailed"));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/messages/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      toast.success(t("deletedToast"));
      setSelected(null);
      router.refresh();
    } catch {
      toast.error(tc("deleteFailed"));
    } finally {
      setBusyId(null);
    }
  }

  if (messages.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <MailOpen
            className="size-10 text-muted-foreground/50"
            aria-hidden="true"
          />
          <p className="text-muted-foreground">{t("empty")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="min-w-[44rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t("cols.name")}</TableHead>
                  <TableHead>{t("cols.subject")}</TableHead>
                  <TableHead>{t("cols.date")}</TableHead>
                  <TableHead>{t("cols.status")}</TableHead>
                  <TableHead className="text-end">{t("cols.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {messages.map((message) => (
                  <TableRow
                    key={message.id}
                    className={message.isRead ? "" : "bg-gold/5"}
                  >
                    <TableCell>
                      <span className="flex items-center gap-2 font-bold">
                        {!message.isRead ? (
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full bg-gold shadow-gold"
                          />
                        ) : null}
                        {message.name}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-56 truncate text-muted-foreground">
                      {message.subject}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {message.dateLabel}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          message.isRead
                            ? "border-border text-muted-foreground"
                            : "border-gold/40 bg-gold/10 text-gold"
                        }
                      >
                        {message.isRead ? t("read") : t("new")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground hover:text-gold"
                          aria-label={t("view")}
                          onClick={() => setSelected(message)}
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busyId === message.id}
                          className="size-8 text-muted-foreground hover:text-destructive"
                          aria-label={tc("delete")}
                          onClick={() => remove(message.id)}
                        >
                          {busyId === message.id ? (
                            <Loader2
                              className="size-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Trash2 className="size-4" aria-hidden="true" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Detail dialog */}
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 pe-6">
                  <Mail className="size-5 shrink-0 text-gold" aria-hidden="true" />
                  {selected.subject}
                </DialogTitle>
                <DialogDescription>
                  {selected.name} · <span dir="ltr">{selected.phone}</span>
                  {selected.email ? (
                    <>
                      {" · "}
                      <span dir="ltr">{selected.email}</span>
                    </>
                  ) : null}
                  {" · "}
                  {selected.dateLabel}
                </DialogDescription>
              </DialogHeader>
              <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-input border border-border bg-muted/40 p-4 text-sm leading-relaxed scrollbar-thin">
                {selected.body}
              </p>
              <DialogFooter className="gap-2">
                {!selected.isRead ? (
                  <Button
                    variant="outline"
                    disabled={busyId === selected.id}
                    onClick={() => markRead(selected.id)}
                    className="font-bold"
                  >
                    <MailOpen className="me-2 size-4" aria-hidden="true" />
                    {t("markRead")}
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  disabled={busyId === selected.id}
                  onClick={() => remove(selected.id)}
                  className="border-destructive/50 font-bold text-destructive hover:bg-destructive hover:text-white"
                >
                  <Trash2 className="me-2 size-4" aria-hidden="true" />
                  {tc("delete")}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
