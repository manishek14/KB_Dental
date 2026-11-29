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
        "mb-12 flex flex-col gap-3 sm:mb-16",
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
      <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-[1.25]">
        {title}
      </h2>
      <span
        className="h-1 w-14 rounded-full bg-linear-to-r from-gold to-gold-soft"
        aria-hidden="true"
      />
      {subtitle ? (
        <p className="leading-relaxed text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
  );
}
