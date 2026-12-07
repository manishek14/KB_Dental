# Phase 18 — Stage D–G Report: Glisse Liquid Glass mobile UI

Branch: `phase18-mobile-glass` (based on `origin/main` @ `e2e0b3e`, Stage C).
Status: **awaiting repository-owner approval — do not merge** (per owner instruction).

## Scope

Mobile-first "Liquid Glass" chrome for the patient panel (`/dashboard`) plus two
surgical fixes. Public marketing pages and the Orchard admin surface are
**unchanged** (Orchard renders its own Razor UI; this design system is scoped to
the Next.js patient panel only — `<lg` viewports; desktop `lg+` keeps the
existing sidebar + topbar).

| Stage | Content | Commit |
|---|---|---|
| D | Glisse Liquid Glass mobile chrome — `Toolbar` (glass header), `TabBar` (fixed bottom nav + unread dot), `Sheet` (full navigation + account actions), `Menu`, `Button`, `Switch` (settings) | `5d374fd` |
| D | `SegmentedControl` for the appointments filter on mobile (Radix Tabs kept on desktop; shared view-state only) | `1f0a2dd` |
| F | `data-scroll-behavior="smooth"` on `<html>` — resolves the Next.js dev warning `missing-data-scroll-behavior`; route transitions now jump instantly, in-page anchor scrolling stays smooth | `48488ff` |
| G | Verification evidence: 8 screenshots (RTL / LTR / desktop), this report, SVG review copies | this commit |

## Independence audit (owner requirement)

Diff base: `origin/main` (`e2e0b3e`) → branch tip. Changed paths:

- `src/app/[locale]/(patient)/layout.tsx` — imports `glisse/styles.css` only
- `src/app/[locale]/layout.tsx` — adds `data-scroll-behavior` attribute only
- `src/components/panel/**` — mobile-glass-chrome (new), topbar, panel app, settings + appointments views
- `src/messages/{fa,en,ar}.json` — one nav label (`more`) each
- `package.json`, `bun.lock` — `glisse@^1.0.2` dependency
- `.zscripts/phase18-stage-dg/**`, `scripts/gen-svg-wrappers.ts`, `docs/phase18-stage-d-g-report.md` — evidence

**No files under `src/app/api/**`, `backend/**`, `src/lib/auth/**`, `src/proxy.ts`,
or `prisma/**` are touched. No API, authentication, booking, or permission logic
changed.** The appointments filter rework is client-side view state; the cancel
flow (`handleCancel`) is untouched.

## Verification (Stage E/F)

| Check | Result |
|---|---|
| ESLint (`eslint .`) | PASS (0 errors) |
| TypeScript (`tsc --noEmit`) | PASS |
| Production build (`next build`, Turbopack, standalone) | PASS — 64/64 pages prerendered |
| Browser E2E (agent-browser, dev server) | PASS — OTP login → dashboard, tab navigation, sheet open/close, segmented filter (4→2 rows on «گذشته»), switch toggle → `settings.update` 200; **zero console errors** across RTL/LTR/desktop sessions |

### Measured bundle delta (Glisse), same-environment production builds

Method: both `e2e0b3e` (baseline) and branch tip were built in the identical
worktree with a fresh install; sizes are the actual files referenced by each
route's `page_client-reference-manifest.json` (gzip = `gzip -9` of the artifact).
Turbopack does not print per-route sizes, so artifacts were measured directly —
no estimates.

| Route (browser-loadable) | baseline | branch | delta |
|---|---|---|---|
| `/[locale]/dashboard` JS | 470,736 B (gz 144,943) | 667,156 B (gz 199,843) | **+196,420 B (+54,900 gz)** |
| `/[locale]/dashboard` CSS | 161,531 B (gz 23,456) | 234,039 B (gz 36,385) | **+72,508 B (+12,929 gz)** |
| `/[locale]` home JS (public) | 935,623 B (gz 270,360) | 1,135,451 B (gz 326,042) | +199,828 B (+55,682 gz) |
| `/[locale]` home CSS (public) | 161,531 B (gz 23,456) | 162,063 B (gz 23,531) | +532 B (+75 gz) |

Cause: `glisse@1.0.2` ships a single 361 KB barrel (`dist/index.js`) and declares
it side-effectful (`"sideEffects": ["./dist/index.js", ...]`), which disables
tree-shaking — the whole library lands in the shared vendor chunk, so **every
route** pays ≈ +55 KB gz JS. The +72 KB raw / +12.9 KB gz CSS is route-scoped to
the patient group (`glisse/styles.css`).

**Recommended follow-up (not in this PR to keep the diff reviewable):** isolate
the chrome behind `next/dynamic` (or upstream a `sideEffects` fix) so public
routes stop carrying the barrel. Expected effect must be re-measured — treat
any projection as an estimate.

### `data-scroll-behavior` warning — root cause

Next.js 16 dev-mode (`disable-smooth-scroll.js`) warns when it detects
`scroll-behavior: smooth` on `<html>` (set in `src/styles/globals.css`) without
the opt-in attribute. Fix adds `data-scroll-behavior="smooth"` to `<html>` in
`src/app/[locale]/layout.tsx` — the documented mechanism for instant route
transitions. Verified: 3 route transitions in the browser produced **zero**
warnings (previously warned once per session).

## Screenshots (Stage G)

`390×844` mobile: `fa-dashboard` (RTL chrome), `fa-appointments` (glass
SegmentedControl), `fa-sheet` (bottom sheet), `fa-settings` (glass Switch),
`en-dashboard` (LTR chrome). Desktop `1440×900`: `fa-dashboard` (unchanged),
`fa-home`, `en-home`. SVG review copies in `svg/` (embedded JPEG; the PNGs are
the canonical artifacts). Next.js dev-tools badge hidden in captures only.

## Known limitations of the GitHub-API mirror

The sandbox has no git credentials; this branch was mirrored through the GitHub
API (commit-per-topic, content-identical, different SHAs from the local branch).
Two artifacts exceed practical API payload limits and live in the **local**
branch only: `bun.lock` (328 KB, +glisse entry — regenerate with `bun install`)
and the raw PNG screenshots (the SVG copies are mirrored instead). A single
token-powered run of `scripts/github-sync.mjs` after merge reconciles the
byte-exact history.
