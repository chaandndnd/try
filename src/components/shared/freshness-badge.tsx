import { describeDaysLeft } from "@/lib/dates";
import { FRESHNESS_META, freshnessFromDaysLeft, type Freshness } from "@/lib/freshness";
import { cn } from "@/lib/utils";

// The coloured freshness pill. Pass `daysLeft` and it works out the level;
// colour is never the only signal: the label is always written out.

export function FreshnessBadge({
  daysLeft,
  freshness,
  showDays = false,
  className,
}: {
  daysLeft?: number;
  freshness?: Freshness;
  showDays?: boolean;
  className?: string;
}) {
  const level = freshness ?? freshnessFromDaysLeft(daysLeft ?? 0);
  const meta = FRESHNESS_META[level];
  return (
    <span
      title={meta.hint}
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        meta.badgeClass,
        className,
      )}
    >
      {meta.label}
      {showDays && daysLeft !== undefined ? (
        <span className="font-normal opacity-90">· {describeDaysLeft(daysLeft)}</span>
      ) : null}
    </span>
  );
}
