# Phase 18 — Route Inventory & Baseline Screenshot Manifest (Stage C)

Branch: `phase18-ui` — captured before any Stage D (Glisse MobileGlass) work.
Baseline purpose: every future mobile-UI change is diffable against these images.

## Page routes (Next.js App Router, `src/app`)

| Route | Group | Notes |
| --- | --- | --- |
| `/[locale]` | (public) | Home — hero slider, sections |
| `/[locale]/about` | (public) | |
| `/[locale]/contact` | (public) | Contact form → `/api/contact` |
| `/[locale]/doctors` | (public) | DB-backed (`/api/clinic/doctors`) |
| `/[locale]/services` | (public) | DB-backed (`/api/clinic/services`) |
| `/[locale]/gallery` | (public) | |
| `/[locale]/news` | (public) | |
| `/[locale]/news/[slug]` | (public) | Article detail |
| `/[locale]/login` | (auth) | OTP + password entry points |
| `/[locale]/register` | (auth) | |
| `/[locale]/dashboard` | (patient) | Patient panel — **Stage D priority**; unauth → login card |
| `/[locale]/admin` (+ `doctors|services|gallery|news|messages`, `new`, `[id]`) | (admin) | Next admin CRUD |
| `/[locale]/[...rest]` | — | Catch-all (404) |

Locales: `fa` (primary, RTL), `en`, `ar`.

## API routes (`src/app/api`)

- `auth/identify`, `auth/login`, `auth/otp/send`, `auth/otp/verify`, `auth/register`, `auth/me`, `auth/logout` — all forward to Banafsheh.Identity (Orchard, port 3005). **Not runnable in this sandbox without booting Orchard.**
- `appointments`, `appointments/mine`, `appointments/slots`, `appointments/cancel`
- `clinic/doctors`, `clinic/services`
- `contact`
- `panel`
- `admin/[entity]`, `admin/[entity]/[id]`

## Orchard boundary (Stage D decision record)

`/orchard` is Razor/server-rendered — NOT a React route. No second React app may be
injected there. Glisse MobileGlass work targets Next.js surfaces only
(patient panel, public pages). Admin-theme styling for Orchard ships via
`backend/src/Banafsheh.Web/wwwroot/admin-theme.css` (BanafshehAdminThemeMiddleware).

## Baseline screenshot matrix (`.zscripts/phase18-baseline/`)

Viewports: `360x800`, `375x812`, `390x844`, `430x932`, `768x1024`, `1440x900`.

- FA routes × 6 viewports: `fa-home`, `fa-doctors`, `fa-services`, `fa-news`,
  `fa-gallery`, `fa-about`, `fa-contact`, `fa-login`, `fa-dashboard` (unauth login-card state)
- `en-home`, `ar-home` at `390x844` + `1440x900` (language coverage)

58 PNGs total, 9.2 MB. Naming: `<w>x<h>_<slug>.png`.

Visual verification: mobile home, desktop home, dashboard-login card render
correctly (RTL, theme, hydration) as of capture.

## Deferred

- Authenticated patient-panel views (dashboard/appointments/invoices/messages/
  support/treatment): require a running Orchard backend; boot it locally during
  Stage D to capture authenticated before/after pairs for the MobileGlass work.
