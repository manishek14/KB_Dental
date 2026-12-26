"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Send, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Owner round §4 — the AI assistant chat window (clinic guide).
 * Pattern ported from ManiOS (ai-chat-window) and re-skinned in the
 * Banafsheh glass/gold language: frosted panel, hairline gold rim, iOS-like
 * spring entrance, RTL-aware bubbles (fa/ar), graceful error when the chat
 * API is down — the critical path never blocks on the assistant.
 */

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

/* Lightweight markdown renderer: **bold**, `code`, newlines (assistant replies only). */
function renderMarkdown(text: string) {
  return text.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={`line-${i}`}>
        {parts.map((part, j) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={`b-${i}-${j}`} className="font-bold text-gold-soft">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
            return (
              <code
                key={`c-${i}-${j}`}
                className="rounded bg-foreground/10 px-1 py-0.5 font-mono text-xs"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return part;
        })}
        {i < text.split("\n").length - 1 && <br />}
      </span>
    );
  });
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-1 px-1 py-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block size-1.5 rounded-full bg-gold/70"
          animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
          transition={{
            duration: 0.8,
            repeat: Infinity,
            delay: i * 0.2,
            ease: "easeInOut",
          }}
        />
      ))}
    </span>
  );
}

export function AiChatWindow({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("aiAssistant");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  /* Owner round 7 §4 — soft-keyboard coexistence. On iOS the keyboard
     shrinks the VISUAL viewport while the layout viewport (where `fixed`
     bottoms anchor) stays full-height, so a static `bottom-24` composer
     ends up UNDER the keyboard. We track visualViewport resize/scroll and:
       - lift the panel so its bottom edge sits just above the keyboard
         (kbOffset = layout-viewport height not covered by the visual one),
       - shrink the message scroll area to the visible viewport height so
         the composer always stays fully visible.
     Android (adjustResize / interactive-widget=resizes-content) shrinks the
     layout viewport itself → kbOffset stays ~0 and the dvh cap shrinks the
     window natively; adjustPan flows report kbOffset > 0 and get the same
     lift. Safe-area is added to the resting anchor; the keyboard-top pin
     does not need it (the keyboard already sits above the home indicator).

     Owner round §7 — two hardening pieces the first pass lacked:
       1. iOS Safari keeps its bottom URL pill floating OVER the bottom edge
          of the visual viewport while the keyboard is open (it overlays
          page content, the pill is not part of it) — the composer gets
          extra clearance above the raw keyboard top on touch-iOS devices.
       2. The document body is scroll-locked while the keyboard is open, so
          the page behind can never pan/fight the keyboard ("double-scroll
          trap"). The lock releases the moment the keyboard or the chat
          closes. The messages scroller also auto-pins to its bottom when
          the keyboard first opens, so the newest bubble stays visible. */
  const [kbOffset, setKbOffset] = useState(0);
  const [vvHeight, setVvHeight] = useState<number | null>(null);
  const [kbPillExtra, setKbPillExtra] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const vv = window.visualViewport;
    if (!vv) return; // ancient runtime — no visual viewport API
    const ua = navigator.userAgent;
    // Touch-iOS: Safari/Chrome iOS float the browser chrome (URL pill / bottom
    // toolbar) over the visual viewport's bottom edge while the keyboard is
    // open — pad the pin so the composer clears it. iPad-as-Mac detection
    // covers iPadOS 13+ desktop-UA mode.
    const isTouchIos =
      /iPhone|iPad|iPod/i.test(ua) ||
      (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const pillExtra = isTouchIos ? 44 : 0;
    const update = () => {
      const delta = Math.max(
        0,
        Math.round(window.innerHeight - (vv.offsetTop + vv.height))
      );
      setKbOffset(delta);
      setVvHeight(Math.round(vv.height));
      // setState inside rAF (never synchronously in the effect body).
      window.requestAnimationFrame(() => setKbPillExtra(pillExtra));
    };
    // First read goes through rAF: setState is never called synchronously
    // inside the effect body (react-hooks/set-state-in-effect).
    const raf = window.requestAnimationFrame(update);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      window.cancelAnimationFrame(raf);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [isOpen]);

  /* Keyboard open → freeze the page behind (no pan-fight) + keep the newest
     message visible inside the shrunk scroller. Restores the previous body
     overflow when the keyboard closes or the chat unmounts. */
  useEffect(() => {
    if (!isOpen || kbOffset <= 0) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen, kbOffset]);

  const scrollToBottom = useCallback(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const suggestions = t.raw("suggestions") as string[];

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const historyForApi = [...messages, userMsg];
      setMessages(historyForApi);
      setInput("");
      setIsLoading(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history: historyForApi.map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });
        const json = (await res.json().catch(() => null)) as {
          reply?: string;
          limited?: boolean;
        } | null;
        const content = json?.reply?.trim()
          ? json.reply
          : json?.limited
            ? t("limitReached")
            : t("errorNotice");
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content,
          },
        ]);
      } catch {
        // Chat API down — friendly notice, critical path unaffected.
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: "assistant",
            content: t("errorNotice"),
          },
        ]);
      } finally {
        setIsLoading(false);
        inputRef.current?.focus();
      }
    },
    [messages, isLoading, t]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] left-4 z-40 flex max-h-[min(600px,72dvh)] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-card border border-gold/25 bg-card/85 shadow-[var(--glass-shadow)] backdrop-blur-xl sm:w-[380px]"
          style={
            kbOffset > 0
              ? {
                  /* Pin: keyboard top + browser-chrome clearance (iOS URL
                     pill) + a hairline gap. The whole panel is capped to
                     the remaining visible height so nothing can overflow
                     the visual viewport or hide behind browser chrome. */
                  bottom: `${kbOffset + kbPillExtra + 8}px`,
                  maxHeight: `${Math.max(
                    220,
                    (vvHeight ?? 480) - 16 - kbPillExtra
                  )}px`,
                }
              : undefined
          }
          initial={{ opacity: 0, y: 24, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.95 }}
          transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
          role="dialog"
          aria-label={t("title")}
        >
          {/* Gold accent hairline */}
          <div
            aria-hidden="true"
            className="h-px w-full bg-gradient-to-r from-transparent via-gold/60 to-transparent"
          />

          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-full bg-gold/15 ring-1 ring-gold/40">
                <Sparkles className="size-4 text-gold" aria-hidden="true" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-black">{t("title")}</span>
                <span className="text-[11px] text-muted-foreground">
                  {t("subtitle")}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={t("close")}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Suggestions (empty state) */}
          {messages.length === 0 && !isLoading && (
            <motion.div
              className="flex flex-wrap gap-2 px-4 pb-3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.15, duration: 0.3 }}
            >
              {suggestions.map((suggestion, i) => (
                <motion.button
                  key={i}
                  type="button"
                  className="rounded-full border border-border/60 bg-background/40 px-3 py-1.5 text-xs text-foreground/80 backdrop-blur-sm transition-colors hover:border-gold/50 hover:bg-gold/10 hover:text-gold"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => void sendMessage(suggestion)}
                >
                  {suggestion}
                </motion.button>
              ))}
            </motion.div>
          )}

          {/* Chat area */}
          <div
            ref={scrollerRef}
            data-mgb-scroll=""
            className="flex-1 overflow-y-auto px-4 py-2 [scrollbar-width:thin]"
          >
            {messages.length === 0 && !isLoading && (
              <div className="flex h-full min-h-28 items-center justify-center text-center">
                <p className="max-w-[26ch] text-xs leading-relaxed text-muted-foreground">
                  {t("welcome")}
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                className={cn(
                  "mb-3 flex",
                  // RTL-aware: user bubbles hug the logical END edge.
                  msg.role === "user" ? "justify-end" : "justify-start"
                )}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                    msg.role === "user"
                      ? "bg-gold text-gold-contrast shadow-gold"
                      : "border border-border/50 bg-background/60 text-foreground/90"
                  )}
                >
                  {msg.role === "assistant" ? (
                    renderMarkdown(msg.content)
                  ) : (
                    msg.content
                  )}
                </div>
              </motion.div>
            ))}

            {isLoading && (
              <motion.div
                className="mb-3 flex justify-start"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="rounded-2xl border border-border/50 bg-background/60 px-3.5 py-2.5 text-[13px] text-muted-foreground">
                  {t("thinking")}
                  <ThinkingDots />
                </div>
              </motion.div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input area */}
          <div className="border-t border-border/50 px-3 py-3">
            <div className="flex items-center gap-2 rounded-input border border-border/60 bg-background/50 px-3 py-1.5 backdrop-blur-sm">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t("placeholder")}
                className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
                disabled={isLoading}
                maxLength={1000}
              />
              <motion.button
                type="button"
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg transition-colors",
                  input.trim() && !isLoading
                    ? "bg-gold text-gold-contrast hover:brightness-105"
                    : "text-muted-foreground/40"
                )}
                whileHover={input.trim() && !isLoading ? { scale: 1.08 } : {}}
                whileTap={input.trim() && !isLoading ? { scale: 0.92 } : {}}
                disabled={!input.trim() || isLoading}
                onClick={() => void sendMessage(input)}
                aria-label={t("send")}
              >
                <Send className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
