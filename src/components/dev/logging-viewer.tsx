"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { DevLogEntry } from "@/lib/dev/log-store";

/**
 * Dev log viewer (client) rendered by /logging (fa + en + ar locales).
 * Default filter: error + warning only, both sources, 2s auto refresh.
 * Persian-first developer tool; list is scrollable (max height) with a
 * styled scrollbar; entries show time, colored level badge and source.
 */

type LevelFilter = "error" | "warning" | "info";
type SourceFilter = "all" | "backend" | "frontend";

const LEVEL_STYLES: Record<
  DevLogEntry["level"],
  { label: string; className: string; dot: string }
> = {
  error: {
    label: "خطا",
    className: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
    dot: "bg-red-500",
  },
  warning: {
    label: "هشدار",
    className:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    dot: "bg-amber-500",
  },
  info: {
    label: "اطلاع",
    className:
      "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30",
    dot: "bg-slate-400",
  },
};

const SOURCE_LABELS: Record<DevLogEntry["source"], string> = {
  backend: "بک‌اند",
  frontend: "فرانت‌اند",
};

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString("fa-IR", { hour12: false }) + "." +
      String(ts % 1000).padStart(3, "0");
  } catch {
    return new Date(ts).toISOString();
  }
}

export function LoggingViewer() {
  const [levels, setLevels] = useState<Record<LevelFilter, boolean>>({
    error: true,
    warning: true,
    info: false,
  });
  const [source, setSource] = useState<SourceFilter>("all");
  const [query, setQuery] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [logs, setLogs] = useState<DevLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const levelsParam = useMemo(
    () =>
      (Object.entries(levels) as [LevelFilter, boolean][])
        .filter(([, on]) => on)
        .map(([k]) => k)
        .join(","),
    [levels]
  );

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (levelsParam) params.set("levels", levelsParam);
      if (source !== "all") params.set("sources", source);
      if (query.trim()) params.set("q", query.trim());
      params.set("limit", "500");
      const res = await fetch(`/api/dev/logs?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { ok?: boolean; logs?: DevLogEntry[] };
      if (data.ok && Array.isArray(data.logs)) setLogs(data.logs);
    } catch {
      /* keep previous list on transport hiccup */
    } finally {
      setLoading(false);
    }
  }, [levelsParam, source, query]);

  useEffect(() => {
    // Initial + filter-triggered refresh. The setState calls inside load()
    // all run after the first await (async continuations), not synchronously
    // in the effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(load, 2000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, load]);

  const clearLogs = async () => {
    await fetch("/api/dev/logs", { method: "DELETE" }).catch(() => undefined);
    load();
  };

  const counts = useMemo(() => {
    const c = { error: 0, warning: 0, info: 0 };
    for (const log of logs) c[log.level] += 1;
    return c;
  }, [logs]);

  return (
    <div dir="rtl" className="mx-auto w-full max-w-5xl px-4 py-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">لاگ‌های توسعه</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            همهٔ خطاها و هشدارهای بک‌اند و فرانت‌اند در یک جا — صفحهٔ فاز توسعه
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            {loading ? "..." : "به‌روزرسانی"}
          </Button>
          <Button variant="destructive" size="sm" onClick={clearLogs}>
            پاک کردن
          </Button>
        </div>
      </header>

      <Card className="mb-4 border-border/60">
        <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
          <div className="flex items-center gap-3">
            {(["error", "warning", "info"] as LevelFilter[]).map((lvl) => (
              <label
                key={lvl}
                className="flex cursor-pointer items-center gap-1.5 text-sm"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={levels[lvl]}
                  onChange={(e) =>
                    setLevels((prev) => ({ ...prev, [lvl]: e.target.checked }))
                  }
                />
                <span
                  className={`inline-block h-2 w-2 rounded-full ${LEVEL_STYLES[lvl].dot}`}
                  aria-hidden="true"
                />
                {LEVEL_STYLES[lvl].label}
              </label>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-sm" role="radiogroup" aria-label="منبع لاگ">
            {(
              [
                ["all", "همه"],
                ["backend", "بک‌اند"],
                ["frontend", "فرانت‌اند"],
              ] as [SourceFilter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={source === value}
                onClick={() => setSource(value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  source === value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجو در پیام‌ها…"
            className="h-9 w-full max-w-64"
            aria-label="جست‌وجو در پیام‌ها"
          />

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
            تازه‌سازی خودکار (۲ ثانیه)
          </label>

          <div className="ms-auto flex items-center gap-2 text-xs">
            <Badge variant="destructive" className="tabular-nums">
              خطا: {counts.error}
            </Badge>
            <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-600 tabular-nums dark:text-amber-400">
              هشدار: {counts.warning}
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              کل: {logs.length}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardContent className="p-0">
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
              <span className="text-2xl" aria-hidden="true">
                ✓
              </span>
              <p className="font-medium">لاگی با این فیلترها نیست</p>
              <p className="text-sm text-muted-foreground">
                سطح خطا و هشدار به‌صورت پیش‌فرض فعال است؛ برای دیدن همهٔ رخدادها
                «اطلاع» را هم تیک بزنید.
              </p>
            </div>
          ) : (
            <ul
              className="dev-log-list max-h-[68vh] overflow-y-auto divide-y divide-border/60"
              role="list"
              aria-label="فهرست لاگ‌ها"
            >
              {logs
                .slice()
                .reverse()
                .map((log) => {
                  const style = LEVEL_STYLES[log.level];
                  const expanded = expandedId === log.id;
                  return (
                    <li key={log.id} className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : log.id)}
                        className="flex w-full flex-wrap items-start gap-x-3 gap-y-1 text-start"
                        aria-expanded={expanded}
                      >
                        <span className="w-24 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                          {formatTime(log.ts)}
                        </span>
                        <Badge
                          variant="outline"
                          className={`shrink-0 border ${style.className}`}
                        >
                          {style.label}
                        </Badge>
                        <Badge variant="secondary" className="shrink-0">
                          {SOURCE_LABELS[log.source]}
                        </Badge>
                        <span className="min-w-0 flex-1 break-words font-mono text-xs leading-relaxed">
                          {log.message}
                        </span>
                        {log.stack ? (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {expanded ? "بستن" : "جزئیات"}
                          </span>
                        ) : null}
                      </button>
                      {expanded && log.stack ? (
                        <pre
                          dir="ltr"
                          className="mt-2 max-h-64 overflow-auto rounded-md border border-border/60 bg-muted/60 p-3 font-mono text-[11px] leading-relaxed"
                        >
                          {log.stack}
                        </pre>
                      ) : null}
                    </li>
                  );
                })}
            </ul>
          )}
        </CardContent>
      </Card>

      <footer className="mt-auto pt-6 text-center text-xs text-muted-foreground">
        صفحهٔ داخلی — روی هاست تولید فقط برای مدیران باز است؛ خاموش‌کردن کامل:
        DISABLE_DEV_LOGGING=1
      </footer>
    </div>
  );
}
