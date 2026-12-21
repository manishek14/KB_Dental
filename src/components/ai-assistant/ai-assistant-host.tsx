"use client";

import { useState } from "react";
import { AiChatButton } from "./ai-chat-button";
import { AiChatWindow } from "./ai-chat-window";

/**
 * Owner round §4 — public-site AI assistant host: floating glass trigger +
 * expandable chat window. Mounted once in the public layout; the chat API
 * being down never blocks the critical path (graceful notice in the window).
 */
export function AiAssistantHost() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <AiChatButton onClick={() => setOpen(true)} />
      <AiChatWindow isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}
