/**
 * Owner round §8 — brand asset wiring (single source).
 *
 * The owner will provide the final logo asset (B-mark + Persian wordmark).
 * Until the file lands in /public, LOGO_MARK_SRC stays EMPTY and the Logo
 * component renders the shipped gradient tile. To swap in the real asset:
 *
 *   1. Drop the file at /public/logo.png (or logo.svg — any browser-safe
 *      raster/vector under ~200 KB, square mark works best).
 *   2. Set LOGO_MARK_SRC to its public path below.
 *   3. If the asset already contains the Persian wordmark, set
 *      LOGO_SHOW_WORDMARK_TEXT = false so the text does not duplicate.
 *
 * Every logo surface (public header, mobile drawer, admin shell, patient
 * panel sidebar, footer, auth brand panel) renders through the shared
 * Logo component, so this file is the ONLY place that needs touching.
 */
export const LOGO_MARK_SRC = "/logo.png";

/** Hide the text wordmark once the provided asset includes it. */
export const LOGO_SHOW_WORDMARK_TEXT = true;

/** Accessible brand name (alt text) — Persian, never translated away. */
export const LOGO_ALT = "کلینیک دندانپزشکی بنفشه";
