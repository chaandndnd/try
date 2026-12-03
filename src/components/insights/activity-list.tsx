import { Leaf, Plus, Trash2, Trophy, Utensils, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { formatDayMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ActivityEntry, ActivityKind } from "@/server/insights/activity";
import { localDay } from "@/server/insights/periods";

// The Dashboard's "Recent activity" list. One row per thing that happened:
// an icon for its kind, what happened, the day, and the points it earned.

const KIND_STYLE: Record<ActivityKind, { icon: LucideIcon; tone: string; label: string }> = {
  ITEM_ADDED: { icon: Plus, tone: "bg-sage text-forest", label: "Added" },
  EATEN: { icon: Utensils, tone: "bg-forest text-cream", label: "Eaten" },
  WASTED: { icon: Trash2, tone: "bg-[#ecd9d4] text-[#7a2a22]", label: "Wasted" },
  POINTS: { icon: Leaf, tone: "bg-oat text-[#5c3d0c]", label: "Points" },
  ACHIEVEMENT: { icon: Trophy, tone: "bg-oat text-[#5c3d0c]", label: "Achievement" },
};

function Row({ entry }: { entry: ActivityEntry }) {
  const style = KIND_STYLE[entry.kind];
  const Icon = style.icon;
  const body = (
    <>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", style.tone)}>
        <Icon className="size-4" aria-hidden="true" />
        <span className="sr-only">{style.label}: </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{entry.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {formatDayMonth(localDay(new Date(entry.at)))}
          {entry.detail ? ` · ${entry.detail}` : ""}
        </span>
      </span>
      {entry.points > 0 ? (
        <span className="shrink-0 rounded-full bg-sage px-2 py-0.5 text-xs font-semibold text-forest tabular-nums">
          +{entry.points}
          <span className="sr-only"> points</span>
        </span>
      ) : null}
    </>
  );
  const classes = "flex items-center gap-3 rounded-2xl px-2 py-2";
  return (
    <li>
      {entry.href ? (
        <Link
          href={entry.href}
          className={cn(classes, "outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50")}
        >
          {body}
        </Link>
      ) : (
        <div className={classes}>{body}</div>
      )}
    </li>
  );
}

export function ActivityList({ entries }: { entries: ActivityEntry[] }) {
  return (
    <ul className="-mx-2 space-y-0.5">
      {entries.map((entry) => (
        <Row key={entry.id} entry={entry} />
      ))}
    </ul>
  );
}
