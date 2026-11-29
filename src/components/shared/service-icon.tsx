import {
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
  type LucideIcon,
} from "lucide-react";

/** Whitelisted lucide icons that services (and the admin editor) may use. */
const serviceIcons: Record<string, LucideIcon> = {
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
