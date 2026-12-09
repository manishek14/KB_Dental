# Phase 20 — Mobile Glass UI Hardening: Implementation Report

Base: `main` @ `074eb7a` (PR #2) · Branch: `phase20-mobile-glass-hardening`

## §1 — 100 % Glass coverage of every interactive control on mobile

Central system: `src/styles/mobile-glass-buttons.css` (mobile-only, `max-width: 63.9375em`;
desktop ≥ 1024 px untouched — verified: **0 of 12** sampled desktop buttons carry any glass).

Three coverage layers — no interactive control can slip through:

| Layer | Selectors | Treatment |
| --- | --- | --- |
| L1 Primary | `button[data-slot]`, `[data-slot='button'/'select-trigger'/'tabs-trigger'/'toggle'/'toggle-group-item'/'dialog-close'/'sheet-close']`, `[data-mgb]`, `[data-mgb-compact]`, `[data-mgb-dot]` | variant-aware translucent tints (default/gold/destructive/outline/secondary/ghost), blur+saturate, rim, top-edge reflection, sheen, depth, pressed/hover/disabled states |
| L2 Surfaces | `sheet-content`, `dialog-content`, `select-content`, `dropdown-menu-content`, `popover-content` + overlays | 24 px frosted glass panels, blurred scrims |
| L3 Safety net | `button:not([data-slot]):not([data-mgb…])`, `[role='button']:not(…)` | universal catch-all: blur + always-visible gloss (`::after` rim + reflection + sheen works even over opaque backgrounds) + 44 px target + focus-visible ring |

`position: relative` anchors live in `@layer components` so explicit Tailwind
`absolute/fixed` utilities (sheet close, in-input password reveal) always win.

New hooks: `data-mgb-compact` (dense controls), `data-mgb-dot` (slider dots —
hit-slop `::before` expands the touch target without layout growth).

Swept native buttons into the system: panel sidebar nav, panel topbar account,
dashboard message rows, messages expand control, login/register password reveal,
hamburger menu links, hero + testimonials dots, view-all buttons (`link` → `ghost`).

## §2 — The seven specified homepage badges removed (UI elements deleted, fa/en/ar)

- Hero eyebrows («ایمپلنت با برترین برندهای جهان» / «ارتودنسی و طراحی لبخند» /
  «کلینیک تخصصی دندانپزشکی بنفشه») — `active.eyebrow` span deleted from
  `hero-slider.tsx` (data contract kept for compatibility).
- «خدمات ما», «درباره بنفشه», «تیم متخصصان», «نمونه کارها» — eyebrow props /
  badge spans removed from `services-section.tsx`, `about-section.tsx`,
  `doctors-section.tsx`, `(public)/page.tsx`.
- DOM-verified in **fa, en, ar**: zero of the seven labels render.

## §3 — Testimonials autoplay rework

- 4.5 s cycle, loop enabled; **visible progress bar** (`role="timer"`, gold fill)
  driven by one rAF that reads the *actual armed timer* — cannot drift.
- Pause sources: hover, **real keyboard focus only** (`:focus-visible` check on
  `focusin` — mouse clicks no longer latch a permanent pause), user toggle,
  hidden tab, section out of viewport, `prefers-reduced-motion`.
- Manual interaction → short 4.5 s interruption (was 8 s), then autoplay resumes.
- Play/Pause button + `aria-pressed` preserved; frozen bar while paused.

Production-verified timeline (393 px, real browser): autoplay advance
0→1; pause holds across two 5 s windows; play resumes; mouse click on dot →
jump to slide 2 → auto-advance at t+4.7 s; keyboard focus freezes bar
(0.264 for 7.3 s) → blur → advance.

## §4 — Patient panel

All views audited control-by-control with computed styles: dashboard 42/42,
appointments / messages / profile / treatments / support / invoices / settings —
all PASS. Glisse chrome untouched.

## §5 — Compatibility

No logic/API/auth/payment changes. RTL/LTR verified (drawer opens right in RTL,
left in LTR; close buttons on logical `end`). Light + dark themes, fa/en/ar.
Zero horizontal overflow at 320/360/375/390/430 px. Backdrop-filter fallback
(`@supports not`) keeps near-solid tints. Reduced-motion collapses transitions.

## §6 — Evidence & tests

- `docs/phase20-evidence/`: home hero (light/dark), booking form, testimonials
  with progress bar, open hamburger menu, patient dashboard, appointments,
  messages, 320 px home.
- ESLint: 0 problems · TypeScript: clean · Production build: passing.
- Live-browser audits on the **production** server (port 3100), computed-style
  sweep via `scripts/phase20-audit.js`: every page 100 % PASS, 0 opaque chips,
  0 undersized targets; console clean.
