"use client";

import { useCallback, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@/i18n/navigation";
import { usePanelStore } from "@/lib/panel-store";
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

/**
 * Shared logout (owner round §8 «خروج از حساب» must actually KILL the session).
 *
 * Root cause of the live bug: the three duplicated handlers only POSTed the
 * server revoke + relied on the httpOnly cookie clear, then navigated home —
 * but the TanStack Query cache still held the fetched `panel-overview`, so
 * reopening «پنل کاربری» instantly re-served the logged-in panel and, inside
 * the 30s staleTime, react-query did not even refetch. Order here matters:
 *  1) await the server revoke (the route clears the auth cookies even when
 *     the backend call itself fails),
 *  2) CLEAR the whole client query cache — this IS the client auth store,
 *     no personal data may survive the click,
 *  3) close the overlay panel,
 *  4) navigate to the locale home and refresh the RSC tree so server-rendered
 *     session UI re-renders logged-out.
 * After this, /{locale}/dashboard and /{locale}/admin answer 401/redirect to
 * login because the cookies are gone — nothing client-side resurrects them.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const closePanel = usePanelStore((s) => s.closePanel);
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" }).catch(
        () => undefined,
      );
    } finally {
      // Client auth store invalidation — see docblock: without this the
      // panel reopens with the pre-logout session.
      queryClient.clear();
      setLoggingOut(false);
      closePanel();
      router.push("/");
      router.refresh();
    }
  }, [loggingOut, queryClient, closePanel, router]);

  return { logout, loggingOut };
}
