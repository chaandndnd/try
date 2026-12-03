import { cn } from "@/lib/utils";

// The pill shown on a finished item in place of the freshness badge.
// An item with nothing left has no freshness to track.
//
// The default is a white pill, made to sit on top of a photo. On a white
// card pass className="bg-muted" so it stays visible.

export function FinishedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full bg-card/95 px-2.5 text-xs font-semibold whitespace-nowrap text-foreground",
        className,
      )}
    >
      Finished
    </span>
  );
}
