import { History, Trash2, Utensils } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { WASTE_REASON_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { formatAmount, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { HistoryEntry } from "@/server/pantry/queries";

// The history list on an item's page: one row each time some of the item
// was eaten or wasted, newest first. It only displays what the server read.

export function ItemHistory({ history, unit }: { history: HistoryEntry[]; unit: string }) {
  if (history.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No history yet"
        description="When you record some of this as eaten or wasted, it is listed here."
        className="py-8"
      />
    );
  }
  return (
    <ul className="divide-y divide-border/70">
      {history.map((entry) => (
        <li key={entry.id} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
          <HistoryIcon kind={entry.kind} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {entry.kind === "CONSUMED" ? "Ate" : "Wasted"} {formatAmount(entry.quantity, unit)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDate(entry.date)} · {describeEntry(entry)}
            </p>
            {entry.note ? <p className="mt-1 text-xs text-muted-foreground">“{entry.note}”</p> : null}
          </div>
          <p className="shrink-0 text-right text-sm tabular-nums">
            {formatInr(entry.estimatedValueInr)}
            <span className="block text-xs text-muted-foreground">estimated</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/** The short remark after the date: when it was eaten, or why it was wasted. */
function describeEntry(entry: HistoryEntry): string {
  if (entry.kind === "WASTED") {
    return entry.reason ? `Reason: ${WASTE_REASON_LABELS[entry.reason]}` : "Wasted";
  }
  if (entry.rescued) return "Rescued: eaten within 2 days of the expiry date";
  return entry.beforeExpiry ? "Before the expiry date" : "After the expiry date";
}

function HistoryIcon({ kind }: { kind: HistoryEntry["kind"] }) {
  const eaten = kind === "CONSUMED";
  const Icon = eaten ? Utensils : Trash2;
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        eaten ? "bg-sage text-forest" : "bg-[#ecd9d4] text-[#7a2a22]",
      )}
    >
      <Icon className="size-4.5" aria-hidden="true" />
    </span>
  );
}
