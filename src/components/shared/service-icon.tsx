import {
  Activity,
  Anchor,
  Baby,
  Brush,
  Gem,
  HeartPulse,
  ScanLine,
  ShieldCheck,
  Smile,
  SmilePlus,
  Sparkles,
  Stethoscope,
  Syringe,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/**
 * Whitelisted lucide icons that services (and the admin editor) may use.
 *
 * Two vocabularies resolve here:
 *  1. literal lucide icon names — what the admin content editor offers
 *     (serviceIconOptions) and stores on Orchard items;
 *  2. clinical service keys — what Orchard's seeded catalog actually sends
 *     ("scaling", "ortho", "whitening", …) plus the legacy static
 *     serviceOptions keys. Previously every one of these MISSED the record
 *     and fell back to the generic Sparkles icon, so all cards showed the
 *     same star-like glyph. Each key now resolves to its own distinct icon.
 */
const serviceIcons: Record<string, LucideIcon> = {
  // Literal lucide icon names (admin editor vocabulary)
  Activity,
  Baby,
  Gem,
  HeartPulse,
  ScanLine,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Syringe,

  // Orchard catalog keys (seeded clinic services)
  scaling: Brush, // جرم‌گیری و بروساژ — cleaning
  ortho: SmilePlus, // ارتودنسی — orthodontics
  whitening: Sparkles, // بلیچینگ — brightness
  implant: Anchor, // کاشت ایمپلنت — anchored fixture
  "root-canal": Wrench, // درمان ریشه — endodontic repair
  composite: Gem, // ترمیم زیبایی کامپوزیت — aesthetic restoration

  // Legacy static serviceOptions keys (dev fallback path)
  orthodontics: SmilePlus,
  endodontics: Wrench,
  cosmetic: Gem,
  pediatric: Baby,
  preventive: ShieldCheck,
};

export function ServiceIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const Icon = serviceIcons[name] ?? Sparkles;
  return <Icon strokeWidth={1.5} className={className} aria-hidden="true" />;
}
