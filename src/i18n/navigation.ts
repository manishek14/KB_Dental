import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/**
 * Locale-aware navigation helpers (Link automatically prefixes the active locale).
 */
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
