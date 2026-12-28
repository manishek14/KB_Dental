/**
 * MAINTAINED Iranian official-holiday dataset — booking registry layer
 * (owner requirement §5).
 *
 * SERVER-ONLY module: no "use client", no next/* imports — it is safe to load
 * from route handlers, and the same file doubles as the import target for the
 * offline verification script (bun /tmp/verify-holidays.ts).
 *
 * ─── Chosen data source ─────────────────────────────────────────────────────
 * https://github.com/1995parham/taghvim-data — plain JSON, fetched as raw
 *.githubusercontent (no API key, no auth, CDN-cached):
 *
 *   /iran/recurring.json       solar-fixed official holidays, Jalali "MM-DD"
 *                              (نوروز ۱–۴، ۱۲ و ۱۳ فروردین، ۱۴/۱۵ خرداد،
 *                              ۲۲ بهمن، ۲۹ اسفند …)
 *   /iran/years/<jy>.json      the per-year lunar (Hijri) closures as concrete
 *                              Jalali dates (e.g. 1405.json carries
 *                              «شهادت امام علی» on 1405-12-09)
 *
 * WHY THIS ONE: it is the only Iranian holiday dataset found that is both raw
 * JSON and actively maintained — CI schema-checks every file, the Taghvim
 * browser extension ships it, and the repo sees daily commits (checked
 * 2026-12, owner round §5). Crucially its README documents the ±1-day
 * crescent caveat AND the actual correction process: when the official
 * moon-sighting (ستاد استهلال) moves a Hijri month start, maintainers push
 * the fix into the year file, so 1405 already matches the official calendar
 * of مؤسسه ژئوفیزیک دانشگاه تهران row-for-row.
 *
 * HIJRI CAVEAT (documented by the source itself): future-year lunar dates are
 * forecasts until the sighting announcements land; an official Iranian Hijri
 * date can still shift ±1 day. That drift is absorbed twice: this dataset is
 * merged over the deterministic engine, and the owner's EXTRA_HOLIDAY_ISO
 * list (iran-holidays.ts) wins last for dates the owner pins manually.
 *
 * Alternates evaluated (for the next maintainer):
 *   - https://holidayapi.ir — keyless API scraped from time.ir; per-day
 *     endpoint only (365 calls to build one year, no bulk), unusable as the
 *     primary fetch.
 *   - https://github.com/iyazdanicharati/IranHollidaysJSON — year files
 *     1404–1410, but frozen since June 2025; its pre-computed 1405 put
 *     ۲۱ رمضان on ۱۰ اسفند while the official calendar says ۹ اسفند
 *     (crescent drift, unfixed).
 *   - https://github.com/Chistara/iran-legal-calculators — vetted official
 *     transcription (source-PDF SHA-256s) but TypeScript, not JSON.
 *
 * ─── Fallback chain (this module never throws) ─────────────────────────────
 *   1. dataset   — fetch above, Next Data Cache revalidate 86400 (daily)
 *                  → source "dataset"
 *   2. cache     — last-good snapshot persisted to
 *                  ${DATA_DIR ?? <cwd>/data}/holiday-cache.json (atomic tmp
 *                  file + rename; dir auto-created; failures ignored)
 *                  → source "cache"
 *   3. engine    — the deterministic registry in @/lib/iran-holidays
 *                  → source "engine"
 *
 * Merge semantics: dataset entries win over the engine on conflict, and
 * EXTRA_HOLIDAY_ISO owner overrides are re-applied AFTER the dataset so they
 * still win last. Fridays are never part of the holiday record — the static
 * isFridayIso check stays responsible for them.
 */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  EXTRA_HOLIDAY_ISO,
  IRAN_HOLIDAYS,
  JALALI_YEARS,
  LUNAR_APPROX_HOLIDAYS,
  addDaysIso,
  jalaliToGregorianIso,
} from "@/lib/iran-holidays";

export type HolidaySourceKind = "dataset" | "cache" | "engine";

export interface HolidayOverrides {
  /** ISO date (yyyy-MM-dd) -> Persian holiday name. */
  map: Map<string, string>;
  /** Which tier of the fallback chain produced `map`. */
  source: HolidaySourceKind;
  /** When the dataset behind `map` was fetched (null for the engine tier). */
  fetchedAt: string | null;
}

// ─── Dataset constants ───────────────────────────────────────────────────────

const DATASET_BASE =
  "https://raw.githubusercontent.com/1995parham/taghvim-data/main/iran";
const RECURRING_URL = `${DATASET_BASE}/recurring.json`;
const YEAR_URL = (jy: number) => `${DATASET_BASE}/years/${jy}.json`;

/** HTTP-level revalidation of every dataset call: daily (Next Data Cache). */
const DATASET_REVALIDATE_S = 86_400;
/**
 * Hard bound for each dataset HTTP call. No AbortSignal is passed to fetch
 * itself — a signal opts the request out of the Next Data Cache entirely —
 * so the timeout is a Promise race that keeps the daily revalidate intact.
 */
const DATASET_TIMEOUT_MS = Number(
  process.env.DATASET_FETCH_TIMEOUT_MS ?? 8_000,
);
/** Coalesces the per-request calls (slots guard, /api/holidays) into one
 * fallback-chain run per server instance per hour; a dead upstream is retried
 * at most hourly instead of per request. */
const MEMO_TTL_MS = 60 * 60_000;
/** Guards against a pathological upstream response blowing up memory. */
const MAX_EVENTS_PER_FILE = 5_000;
const CACHE_VERSION = 1;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ─── Dataset shape (taghvim-data) ────────────────────────────────────────────
// { events: [{ jalali?: "MM-DD"|"YYYY-MM-DD", gregorian?: "...", holiday?: boolean,
//              title?: string | { fa?: string } }] }
// Only holiday === true entries are collected; non-holiday occasions (شب یلدا …)
// must stay bookable.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Persian display name of an event (string title, or its `fa` field). */
function persianTitleOf(event: Record<string, unknown>): string | null {
  const title = event.title;
  if (typeof title === "string" && title.trim()) return title.trim();
  if (isRecord(title) && typeof title.fa === "string" && title.fa.trim()) {
    return title.fa.trim();
  }
  return null;
}

/** "MM-DD" (recurring) or "YYYY-MM-DD" (year file) -> Jalali parts; null on garbage. */
function parseJalali(
  value: unknown,
  withYear: boolean,
): { jy: number; jm: number; jd: number } | null {
  if (typeof value !== "string") return null;
  const match = withYear
    ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
    : /^(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const jy = withYear ? Number(match[1]) : 0;
  const jm = Number(match[withYear ? 2 : 1]);
  const jd = Number(match[withYear ? 3 : 2]);
  if (jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  return { jy, jm, jd };
}

/** Year file: one Jalali year's lunar closures, concrete dates. */
function collectYearFile(
  map: Map<string, string>,
  payload: unknown,
  expectedYear: number,
): void {
  if (!isRecord(payload) || !Array.isArray(payload.events)) return;
  for (const raw of payload.events.slice(0, MAX_EVENTS_PER_FILE)) {
    if (!isRecord(raw) || raw.holiday !== true) continue;
    const parts = parseJalali(raw.jalali, true);
    if (!parts || parts.jy !== expectedYear) continue;
    const name = persianTitleOf(raw);
    if (!name) continue;
    try {
      map.set(jalaliToGregorianIso(parts.jy, parts.jm, parts.jd), name);
    } catch {
      continue; // one malformed row must not sink the whole file
    }
  }
}

/**
 * Recurring solar-fixed events. Jalali-anchored only: the gregorian-anchored
 * entries in this file (کریسمس، آغاز سال نو میلادی) are minority/observance
 * days that never close the whole country — the deterministic engine does not
 * block them either, so the booking registry keeps them bookable.
 */
function collectRecurring(map: Map<string, string>, payload: unknown): void {
  if (!isRecord(payload) || !Array.isArray(payload.events)) return;
  for (const raw of payload.events.slice(0, MAX_EVENTS_PER_FILE)) {
    if (!isRecord(raw) || raw.holiday !== true) continue;
    const parts = parseJalali(raw.jalali, false);
    if (!parts) continue;
    const name = persianTitleOf(raw);
    if (!name) continue;
    for (const jy of JALALI_YEARS) {
      try {
        map.set(jalaliToGregorianIso(jy, parts.jm, parts.jd), name);
      } catch {
        continue;
      }
    }
  }
}

async function fetchDatasetJson(url: string): Promise<unknown> {
  const request = fetch(url, { next: { revalidate: DATASET_REVALIDATE_S } })
    .then((res) => (res.ok ? res.json() : null)) // 404 (missing year file) etc. -> null
    .catch(() => null); // never rejects: the timeout race can't leak rejections
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), DATASET_TIMEOUT_MS);
  });
  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch every dataset file for the engine's year window. All-or-nothing per
 * file (each independently may 404 / time out / be malformed); any surviving
 * entries count as a dataset hit — a partial dataset still beats no dataset
 * because the merge is additive and the engine fills the gaps.
 */
async function fetchDatasetMap(
  years: readonly number[],
): Promise<Map<string, string> | null> {
  const settled = await Promise.allSettled([
    fetchDatasetJson(RECURRING_URL),
    ...years.map((jy) => fetchDatasetJson(YEAR_URL(jy))),
  ]);

  const map = new Map<string, string>();
  const recurring = settled[0];
  if (recurring.status === "fulfilled" && recurring.value) {
    collectRecurring(map, recurring.value);
  }
  settled.slice(1).forEach((entry, index) => {
    if (entry.status === "fulfilled" && entry.value) {
      collectYearFile(map, entry.value, years[index]);
    }
  });

  // An empty result must NOT shadow the cache/engine tiers.
  return map.size > 0 ? map : null;
}

// ─── Last-good snapshot file ─────────────────────────────────────────────────

function cacheFilePath(): string {
  const dir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  return path.join(dir, "holiday-cache.json");
}

/** Atomic, best-effort write: callers keep running when the disk says no. */
async function writeCacheFile(
  map: Map<string, string>,
  fetchedAt: string,
): Promise<void> {
  try {
    const file = cacheFilePath();
    await mkdir(path.dirname(file), { recursive: true });
    const payload = JSON.stringify({
      version: CACHE_VERSION,
      fetchedAt,
      holidays: Object.fromEntries(map),
    });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, payload, "utf8");
    await rename(tmp, file); // atomic on the same filesystem
  } catch {
    // cache is an optimization, never a dependency
  }
}

async function readCacheFile(): Promise<{
  map: Map<string, string>;
  fetchedAt: string | null;
} | null> {
  try {
    const raw = await readFile(cacheFilePath(), "utf8");
    const parsed = JSON.parse(raw) as {
      fetchedAt?: unknown;
      holidays?: unknown;
    };
    if (!isRecord(parsed) || !isRecord(parsed.holidays)) return null;
    const map = new Map<string, string>();
    for (const [iso, name] of Object.entries(parsed.holidays)) {
      if (!ISO_DATE_RE.test(iso)) continue;
      if (typeof name !== "string" || !name.trim()) continue;
      map.set(iso, name.trim());
    }
    if (map.size === 0) return null;
    return {
      map,
      fetchedAt: typeof parsed.fetchedAt === "string" ? parsed.fetchedAt : null,
    };
  } catch {
    return null; // missing/corrupt snapshot = no snapshot
  }
}

// ─── Fallback chain ──────────────────────────────────────────────────────────

/**
 * Engine first, dataset merged over it (dataset wins on conflicts), and the
 * owner-directed EXTRA_HOLIDAY_ISO overrides re-applied LAST so the owner's
 * pinned dates survive even a dataset that disagrees with them.
 *
 * Owner round §8 (holiday single-day bug): the engine's Umm al-Qura lunar
 * walk drifts ±1 day from the OFFICIAL Iranian Hijri calendar, and when the
 * authoritative dataset disagreed, BOTH cells stayed red — the owner's Dey
 * 1405 screenshot: مبعث painted ۱۵ دی (walk) AND ۱۶ دی (dataset), نیمه شعبان
 * painted ۲۳+۲۴ دی. Fix: every LUNAR-APPROXIMATION cell adjacent to a day
 * the authoritative sources (dataset ∪ owner EXTRA) already close is the
 * drift ghost and is DROPPED before the merge. A day the authoritative
 * sources themselves also mark (e.g. عید فطر ۱+۲ شوال) always survives:
 * only approximation-provenance cells can be ghosts, and never authoritative
 * ones. Fridays are untouched (they never ride the holiday record).
 */
function mergeWithEngine(dataset: Map<string, string>): Map<string, string> {
  const merged = new Map(IRAN_HOLIDAYS);

  const authoritative = new Set<string>(dataset.keys());
  for (const extra of EXTRA_HOLIDAY_ISO) authoritative.add(extra.iso);

  for (const iso of authoritative) {
    for (const ghost of [addDaysIso(iso, -1), addDaysIso(iso, 1)]) {
      if (LUNAR_APPROX_HOLIDAYS.has(ghost) && !authoritative.has(ghost)) {
        merged.delete(ghost);
      }
    }
  }

  for (const [iso, name] of dataset) {
    merged.set(iso, name);
  }
  for (const extra of EXTRA_HOLIDAY_ISO) {
    merged.set(extra.iso, extra.name);
  }
  return merged;
}

async function loadOverrides(
  years: readonly number[] = JALALI_YEARS,
): Promise<HolidayOverrides> {
  // 1. maintained dataset (network, daily revalidate) — for the REQUESTED
  // Jalali years (owner round §9: arbitrary years, not just the old hardcap;
  // a missing year file degrades honestly to the engine tiers).
  const dataset = await fetchDatasetMap(years);
  if (dataset) {
    const fetchedAt = new Date().toISOString();
    await writeCacheFile(dataset, fetchedAt);
    return { map: mergeWithEngine(dataset), source: "dataset", fetchedAt };
  }

  // 2. last-good snapshot (the dataset that some earlier run did fetch)
  const cached = await readCacheFile();
  if (cached) {
    return {
      map: mergeWithEngine(cached.map),
      source: "cache",
      fetchedAt: cached.fetchedAt,
    };
  }

  // 3. deterministic engine — the original always-available registry
  return { map: mergeWithEngine(new Map()), source: "engine", fetchedAt: null };
}

const memoByKey = new Map<
  string,
  { at: number; value: Promise<HolidayOverrides> }
>();

/**
 * The merged holiday registry for booking (owner requirement §5). Never
 * throws and never rejects — every failure degrades to the next tier.
 *
 * Owner round §9 — `opts.years` scopes the DATASET fetch to the requested
 * Jalali years (lazy per-month/year navigation fetches just that year);
 * the ENGINE tier already covers solar-fixed holidays for every year in
 * 1400–1460 and lunar approximations inside LUNAR_COVERAGE only. Results
 * are memoized BY YEAR SET (cache by year/month per the owner contract).
 *
 * `opts.fresh` bypasses the in-process memo (used by the verification script
 * to exercise the cache/engine tiers directly).
 */
export async function getHolidayOverrides(
  opts?: { fresh?: boolean; years?: readonly number[] },
): Promise<HolidayOverrides> {
  const years = opts?.years ?? JALALI_YEARS;
  if (opts?.fresh) {
    return loadOverrides(years);
  }
  const key = [...years].sort((a, b) => a - b).join(",");
  const now = Date.now();
  const hit = memoByKey.get(key);
  if (hit && now - hit.at < MEMO_TTL_MS) {
    return hit.value;
  }
  const value = loadOverrides(years);
  memoByKey.set(key, { at: now, value });
  return value;
}
