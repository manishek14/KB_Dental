import { CircleAlert } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";

/**
 * Owner round §4 — shared glass error card for every reason a review link
 * cannot be used (no token / invalid signature / expired / already consumed
 * / appointment no longer completed). The caller passes the locale-resolved
 * reason message (pages.review.invalidToken | usedToken | expiredToken) and
 * the localized back-home label (pages.review.backHome).
 */
export function ReviewTokenErrorCard({
  message,
  backLabel,
}: {
  message: string;
  backLabel: string;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center px-4 py-16">
      <div className="w-full rounded-card border border-border/70 bg-card/80 p-8 text-center shadow-card backdrop-blur-md sm:p-10">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10 ring-1 ring-destructive/30">
          <CircleAlert className="size-7 text-destructive" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-xl font-black tracking-tight sm:text-2xl">
          {message}
        </h1>
        <Button asChild variant="outline" className="mt-8 font-bold">
          <Link href="/">{backLabel}</Link>
        </Button>
      </div>
    </div>
  );
}
