"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  PanelAction,
  PanelOverview,
  PanelSettingsData,
} from "@/lib/panel-types";

async function fetchOverview(): Promise<PanelOverview> {
  const res = await fetch("/api/panel", { cache: "no-store" });
  // Session expired or anonymous visitor: send to login instead of showing
  // a generic error screen on the personal-data page.
  if (res.status === 401 && typeof window !== "undefined") {
    const locale = window.location.pathname.split("/")[1] || "fa";
    // Absolute URL (not a relative assign target) so navigation is explicit
    // about crossing to the login page from any panel route.
    const loginUrl = new URL(`/${locale}/login`, window.location.origin);
    window.location.assign(loginUrl.href);
    throw new Error("AUTH_REQUIRED");
  }
  const json = (await res.json()) as { ok: boolean; data?: PanelOverview };
  if (!res.ok || !json.ok || !json.data) {
    throw new Error("PANEL_UNAVAILABLE");
  }
  return json.data;
}

export function usePanelData() {
  return useQuery({
    queryKey: ["panel-overview"],
    queryFn: fetchOverview,
    staleTime: 30_000,
  });
}

async function postAction(action: PanelAction) {
  const res = await fetch("/api/panel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  const json = (await res.json()) as { ok: boolean; error?: string };
  if (!res.ok || !json.ok) {
    throw new Error(json.error ?? "PANEL_ACTION_FAILED");
  }
  return json;
}

export function usePanelAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postAction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panel-overview"] });
    },
  });
}

export type PanelSettingsPatch = Pick<
  PanelSettingsData,
  "smsReminder" | "emailNotices"
>;
