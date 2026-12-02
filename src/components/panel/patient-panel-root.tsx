"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  panelHashFor,
  usePanelStore,
  viewFromHash,
} from "@/lib/panel-store";
import { PatientPanelApp } from "./patient-panel-app";

/**
 * Overlay host for the patient panel on public pages.
 * Syncs the open state with the URL hash (#/panel, #/panel/invoices, ...)
 * so the panel is deep-linkable, locks body scroll while open and
 * closes on Escape / browser-back.
 */
export function PatientPanelRoot() {
  const open = usePanelStore((s) => s.open);
  const view = usePanelStore((s) => s.view);
  const openPanel = usePanelStore((s) => s.openPanel);
  const closePanel = usePanelStore((s) => s.closePanel);
  const reduceMotion = useReducedMotion();

  /* Initialize from URL and keep in sync with browser history. */
  useEffect(() => {
    const apply = () => {
      const state = viewFromHash(window.location.hash);
      if (state) {
        openPanel(state.view);
      } else {
        closePanel();
      }
    };
    apply();
    window.addEventListener("hashchange", apply);
    window.addEventListener("popstate", apply);
    return () => {
      window.removeEventListener("hashchange", apply);
      window.removeEventListener("popstate", apply);
    };
  }, [openPanel, closePanel]);

  /* Push hash changes whenever the store state changes. */
  useEffect(() => {
    const wanted = open ? panelHashFor(view) : "";
    if (window.location.hash !== wanted) {
      window.history.pushState(null, "", wanted || window.location.pathname);
    }
  }, [open, view]);

  /* Lock body scroll + Escape to close. */
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, closePanel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
          transition={{
            duration: reduceMotion ? 0.15 : 0.35,
            ease: [0.4, 0, 0.2, 1],
          }}
          className="fixed inset-0 z-[80] bg-background"
          role="dialog"
          aria-modal="true"
          aria-label="Patient panel"
        >
          <PatientPanelApp overlay />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
