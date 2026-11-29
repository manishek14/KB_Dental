import { create } from "zustand";

export type PanelView =
  | "dashboard"
  | "appointments"
  | "treatment"
  | "invoices"
  | "messages"
  | "profile"
  | "settings"
  | "support";

interface PanelState {
  open: boolean;
  view: PanelView;
  openPanel: (view?: PanelView) => void;
  closePanel: () => void;
  setView: (view: PanelView) => void;
}

export const panelViews: PanelView[] = [
  "dashboard",
  "appointments",
  "treatment",
  "invoices",
  "messages",
  "profile",
  "settings",
  "support",
];

export const usePanelStore = create<PanelState>((set) => ({
  open: false,
  view: "dashboard",
  openPanel: (view) =>
    set((state) => ({ open: true, view: view ?? state.view })),
  closePanel: () => set({ open: false }),
  setView: (view) => set({ view }),
}));

/** URL hash helpers so the panel is deep-linkable from the homepage (#/panel). */
export function panelHashFor(view: PanelView): string {
  return view === "dashboard" ? "#/panel" : `#/panel/${view}`;
}

export function viewFromHash(hash: string): {
  open: boolean;
  view: PanelView;
} | null {
  const match = /^#\/panel(\/([a-z]+))?$/i.exec(hash);
  if (!match) return null;
  const view = (match[2] ?? "dashboard") as PanelView;
  return { open: true, view: panelViews.includes(view) ? view : "dashboard" };
}
