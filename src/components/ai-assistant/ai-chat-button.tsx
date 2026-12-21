"use client";

import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * Owner round §4 — floating AI assistant trigger.
 * Pattern ported from ManiOS (ai-chat-button): a circular floating GLASS
 * button with a subtle pulsing gold glow and Framer Motion hover/tap.
 * Positioned bottom-START opposite content edges; sits under the panel
 * overlay (z-80) and the sheet/dialog layers (z-90) so it never fights
 * real chrome.
 */
export function AiChatButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("aiAssistant");

  return (
    <motion.button
      type="button"
      className="ai-chat-pulse fixed bottom-6 left-6 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-gold/40 bg-[var(--glass-bg)] text-gold shadow-[var(--glass-shadow)] backdrop-blur-md transition-colors hover:bg-[var(--glass-bg-hover)] hover:text-white"
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      aria-label={t("open")}
    >
      <Sparkles className="size-6" aria-hidden="true" />
    </motion.button>
  );
}
