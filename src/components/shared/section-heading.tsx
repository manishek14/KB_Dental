import { cn } from "@/lib/utils";

export function SectionHeading({
  title,
  subtitle,
  align = "center",
}: {
  title: string;
  subtitle?: string;
  align?: "center" | "start";
}) {
  return (
    <div
      className={cn(
        "mb-10 flex flex-col gap-3",
        align === "center"
          ? "mx-auto max-w-2xl items-center text-center"
          : "items-start"
      )}
    >
      <span className="h-1 w-12 rounded-full bg-gold" aria-hidden="true" />
      <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      {subtitle ? (
        <p className="leading-relaxed text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
  );
}
