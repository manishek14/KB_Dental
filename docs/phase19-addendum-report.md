# Phase 19 — Addendum Implementation Report (§11–§15)

Branch: `phase19-glass-system` (independent, branched from `main` @ `68c5992`)
Scope guard: booking / payment / auth / permissions untouched. Production
database never touched — all DB work happened on a **copied** SQLite database
in an isolated worktree (`/tmp/p19-worktree`), with the main `db/custom.db`
backed up to `db/custom.db.pre-phase19-*.backup` before the additive schema
push on the dev copy.

---

## §11 Testimonials — "What Our Patients Say?"

| Requirement | Status | Implementation |
|---|---|---|
| 11.1 Remove "Patient Reviews" badge | ✅ | `eyebrow` no longer passed for the testimonials section (`(public)/page.tsx`); title + description kept; section padding tightened `py-24/32 → py-20/28` |
| 11.2 Automatic carousel | ✅ | Custom autoplay engine on Embla (`testimonials-section.tsx`): 4.5s cadence, loops, smooth 30-duration scroll; **pauses** on hover, keyboard focus-in, any manual interaction (pointerdown/wheel/keys, 8s soft pause), hidden tab (`visibilitychange`), off-viewport (`IntersectionObserver`, 35% threshold); fully disabled under `prefers-reduced-motion`; visible play/pause control (WCAG 2.2.2) |
| 11.3 Edge fade coordinated with slides | ✅ | Symmetric viewport-fixed CSS mask on the Embla overflow container (`globals.css › .testimonials-viewport`): partially-visible cards fade as they travel through the edge zones (3% mobile / 5.5% sm / 6% lg — always inside card padding so the active card and its text remain fully readable); clamped testimonial tails fade via `testimonial-text-fade` (mounted only when text actually overflows — ResizeObserver detection); full text always stays in the accessibility tree |
| 11.4 Cards | ✅ | Dark green + gold identity, stars + patient info kept, consistent flex-column heights, 1/2/3 cards per view (full/½/⅓), mobile shows one card with no overflow; content unchanged (5 existing i18n reviews) |

Bonus fixes: prev/next buttons had `aria-label={t("eyebrow")}` (wrong label)
— now proper localized labels (`home.testimonials.prev/next/goToSlide`).

## §12 News & Events — "Banafsheh News"

| Requirement | Status | Implementation |
|---|---|---|
| 12.1 Remove badge + category labels | ✅ | Badge above title removed; absolute category pill removed from homepage cards. **UI-only** — `categoryKey` data untouched in DB/CMS |
| 12.2 Featured Event on homepage | ✅ | Gold border (`border-gold` + `ring-1 ring-gold/60` + `shadow-gold`) + a faint gold top hairline highlight; size/structure identical to regular cards; regular cards unchanged; no category labels reintroduced |
| 12.3 Admin control | ✅ | "Display as Featured Event" Switch in the news create/edit form (`content-editor.tsx`), default **off**, bound to the stored `isFeatured` column; persists after save (verified: create ON → DB true; edit OFF → DB false); admin list shows a gold "ویژه" badge on featured rows |
| 12.4 Technical constraints | ✅ | Data source identified: Prisma `ContentArticle` (news is 100% Prisma; Orchard handles auth/clinic only). Additive field `isFeatured Boolean @default(false)` — **no destructive migration**; existing rows default false; Zod `articleCreateSchema.isFeatured` flows through the generic admin CRUD unchanged; homepage ranks featured articles first (newest-first within each group, 3 slots) so campaigns always surface |

Verified end-to-end in the browser (admin login → create with switch ON →
gold card on homepage → edit switch OFF → normal card; DB state checked at
each step).

## §13 Universal Mobile Glass UI

Shared system in **one file** — `src/styles/mobile-glass-buttons.css`
(≤ lg / 1023.98px only; desktop completely untouched — verified: computed
`backdrop-filter: none`, `min-height: auto` at 1440×900).

- Targets **stable component slots** (no fragile global selectors):
  `[data-slot='button']`, `[data-slot='select-trigger']`,
  `[data-slot='tabs-trigger']`, `[data-slot='dialog-close']`,
  `[data-slot='sheet-close']`, plus opt-in `[data-mgb]` for ad-hoc controls.
- `Button` primitive extended with `data-variant` / `data-size` hooks →
  variant-aware translucent surfaces: default/gold/destructive/outline/
  secondary/ghost keep distinct identity; `link` excluded (not button-like).
- Glisse-faithful recipe (not bare blur): saturating 14px backdrop blur,
  hairline rim + top light reflection via `::before` (z-index −1 so focus
  rings / gold glows are never overridden), natural depth shadows,
  brighter hover, deeper pressed state, **no size change on press**
  (`max-lg:active:scale-100`).
- Touch targets: 44px min (40px for `sm`, 44px icon buttons) on mobile only.
- `@supports not (backdrop-filter)` fallback → near-solid tints
  (`--mgb-alpha` multiplier); `prefers-reduced-motion` → no transitions.
- Compilation note: the standard `backdrop-filter` must be declared **last**
  (after the `-webkit-` form) so LightningCSS keeps it — caught during audit.

### Coverage audit (components reviewed: 26 types / usage sites)

| Layer | Items | Handling |
|---|---|---|
| shadcn `Button` (all call-sites incl. `asChild` links, dialog/dropdown triggers, carousel arrows, forms, modals, admin CRUD, pagination) | 1 primitive, ~120 usages | automatic via `[data-slot='button']` |
| `Select` triggers | 1 primitive | `[data-slot='select-trigger']` |
| `Tabs` triggers | 1 primitive | `[data-slot='tabs-trigger']` |
| Dialog/Sheet close icons | 2 primitives | `[data-slot='dialog-close']` / `[data-slot='sheet-close']` (circular) |
| Hero slider controls (play/pause, prev/next) | 3 raw buttons | `data-mgb` |
| Gallery / News filter chips | 2 raw-button groups | `data-mgb` |
| Appointment time-slot chips | 1 raw-button group | `data-mgb` |
| Dashboard quick-action tiles | 6 tiles | `data-mgb` |
| Panel glass-sheet nav rows | 8 rows | `data-mgb` |
| Glisse primitives (toolbar, tab bar, menu, sheet footer buttons, switch) | 5 components | already Glisse glass (phase 18) |
| Carousel dot indicators (testimonials, hero) | 2 groups | indicators, not buttons — excluded by design |
| Password-eye toggles inside inputs; login "back" text control | 4 | input affordances / link-like — excluded (documented) |
| Desktop-only raw buttons (panel sidebar/topbar) | 2 | outside mobile scope |

Result: **no button left unglassed on mobile across homepage, header/menu,
hero, services, doctors, gallery, testimonials, news, footer, booking form,
auth pages, patient panel (dashboard/profile/messages/appointments/…),
news/services/doctors/gallery pages and the Next.js admin panel**; RTL/LTR
verified; disabled state stays distinguishable; focus-visible rings intact.

## §14 Mobile dashboard review (iPhone 16, 393×852, `/fa#/panel`)

Audited the **Next.js patient panel** (not the Orchard `/orchard/Admin`):

- Glass toolbar (top, `pt-[max(env(safe-area-inset-top),8px)]`) and Liquid
  Glass bottom tab bar (`pb-[max(env(safe-area-inset-bottom),12px)]`) — both
  verified live (computed `backdrop-filter` from Glisse glass).
- Bottom bar (72px wrapper incl. safe-area) does **not** cover content:
  scrollable column carries `pb-32` (128px) ≥ bar height (60px) + inset.
- Tab touch targets 72×52px; no horizontal scroll (`scrollWidth ==
  clientWidth`); glass sheet + destructive logout verified; contrast checked
  on dark theme; desktop (lg+) never renders the mobile chrome.
- Dev-tools overlay items in the recording (red `N`, "1 Issue", Rendering)
  are Next.js development indicators — not site UI. Investigated real
  console output instead: **zero console errors / missing-message warnings**
  after the i18n keys landed (earlier MISSING_MESSAGE entries in dev.log were
  transient during development, before the keys were added).

## §15 Test results

**Testimonials** (browser-verified at 390×844, fa/en/ar):
- Autoplay advances (~4.5s) ✅; hover pause 7s static ✅; resume after leave ✅
- Prev/Next ✅; dots ✅; play/pause toggle ✅ (aria-pressed + label swap)
- Edge fade coordinated with slide motion (mask on viewport, slides travel
  through it) ✅; clamped-tail fade mounts only on real overflow ✅
- Manual navigation works on mobile ✅; reduced-motion disables autoplay ✅

**News & Events**:
- No badge above title; no category badges on cards ✅ (fa/en/ar)
- Regular cards: no gold border ✅; featured ON → gold border ✅; OFF →
  normal ✅; old/static data renders without errors ✅; featured value
  persists after refresh/re-render ✅ (DB checked)

**Universal Glass UI**:
- Mobile buttons glass on main pages + panels (computed-style verified on
  ~25 controls across homepage, booking form, panel dashboard, sheet) ✅
- fa/en/ar glass rendering ✅; variants remain distinguishable ✅; bottom nav
  does not interfere with content ✅; desktop unchanged ✅

**Added field / migration**: `ContentArticle.isFeatured` (additive, default
false). **Production database: never modified** (isolated copy + backup).
**User panel & booking regression**: none — login, panel views, booking
form submit and auth flows exercised during verification with zero console
errors.

## Evidence

`docs/phase19-evidence/` — before/after PNGs; `docs/phase19-evidence/svg-lite/`
— lightweight SVG review copies (render on GitHub):
- before/after mobile homepage (fa, 390×844)
- before/after testimonials (badge removed, glass controls, autoplay dots)
- featured gold-border card close-up
- before/after patient dashboard + glass sheet (393×852)
- after desktop homepage (1440×900)
