import { cn } from "@/lib/utils";

export function SectionHeading({
  title,
  subtitle,
  eyebrow,
  align = "center",
  className,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  align?: "center" | "start";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-14 flex flex-col gap-4 sm:mb-20",
        align === "center"
          ? "mx-auto max-w-2xl items-center text-center"
          : "items-start",
        className
      )}
    >
      {eyebrow ? (
        <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-gold">
          {eyebrow}
        </span>
      ) : null}
      <h2 className="text-4xl font-black tracking-tight sm:text-5xl lg:text-[3.25rem] lg:leading-[1.22]">
        {title}
      </h2>
      <span
        className="h-1 w-16 rounded-full bg-linear-to-r from-gold to-gold-soft shadow-[0_0_14px_rgba(212,175,55,0.45)]"
        aria-hidden="true"
      />
      {subtitle ? (
        <p className="leading-relaxed text-muted-foreground sm:text-lg">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}
