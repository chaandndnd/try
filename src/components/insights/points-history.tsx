import type { PointReason } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { localDay } from "@/server/insights/periods";
import type { PointsEntry } from "@/server/insights/points";

// The points history on the Eco Points page: one row per stored award,
// newest first, with what earned it, when, and how many points.

const REASON_LABELS: Record<PointReason, string> = {
  ITEM_ADDED: "Item added",
  CONSUMED_BEFORE_EXPIRY: "Eaten in time",
  RESCUE_BONUS: "Rescue bonus",
  ZERO_WASTE_WEEK: "Zero-waste week",
  ACHIEVEMENT: "Achievement",
};

export function PointsHistory({ entries }: { entries: PointsEntry[] }) {
  return (
    // A long history scrolls inside the card instead of stretching the page.
    // "relative" keeps the hidden screen-reader labels inside the scroll box.
    <ul
      className="relative max-h-[32rem] divide-y divide-border overflow-y-auto pr-2"
      data-testid="points-history"
      tabIndex={0}
      aria-label="Points history"
    >
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-center gap-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{entry.description}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {REASON_LABELS[entry.reason] ?? "Points"} · {formatDate(localDay(new Date(entry.createdAt)))}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-sage px-2.5 py-1 text-sm font-semibold text-forest tabular-nums">
            +{entry.points}
            <span className="sr-only"> points</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
