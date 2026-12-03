import { isoToDate } from "@/lib/dates";
import { FRESHNESS_META, freshnessFromDaysLeft } from "@/lib/freshness";
import { cn } from "@/lib/utils";
import type { TimelineDay } from "@/server/insights/charts";

// The Dashboard's expiry timeline: the next 14 days as two calendar weeks.
// A day with items due shows how many, coloured with the same freshness
// colours as the badges, and names them. Colour is never the only signal:
// every busy day carries its count and its item names as text.

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MAX_NAMES = 2;

function DayCell({ day }: { day: TimelineDay }) {
  const meta = FRESHNESS_META[freshnessFromDaysLeft(day.daysLeft)];
  const weekday = day.daysLeft === 0 ? "Today" : WEEKDAYS[isoToDate(day.date).getUTCDay()];
  const dayOfMonth = Number(day.date.slice(8));
  const busy = day.count > 0;
  return (
    <li
      title={busy ? `${day.label}: ${day.names.join(", ")}` : undefined}
      className={cn(
        "flex min-h-24 flex-col rounded-2xl border px-1.5 py-2 sm:px-2.5",
        busy ? "border-border bg-card" : "border-transparent bg-paper",
      )}
    >
      <p className={cn("text-[0.65rem] font-medium tracking-wide uppercase", day.daysLeft === 0 ? "text-terracotta-deep" : "text-muted-foreground")}>
        {weekday}
      </p>
      <p className={cn("font-heading text-lg leading-tight tabular-nums", !busy && "text-muted-foreground/70")}>{dayOfMonth}</p>
      {busy ? (
        <>
          <span className={cn("mt-1.5 inline-flex h-5 w-fit items-center rounded-full px-1.5 text-[0.7rem] font-semibold", meta.badgeClass)}>
            {day.count}
            <span className="sr-only">
              {" "}
              {day.count === 1 ? "item" : "items"} due, {meta.label}
            </span>
          </span>
          <ul className="mt-1.5 hidden space-y-0.5 text-[0.7rem] leading-tight text-foreground/80 sm:block">
            {day.names.slice(0, MAX_NAMES).map((name, index) => (
              <li key={`${name}-${index}`} className="truncate">
                {name}
              </li>
            ))}
            {day.names.length > MAX_NAMES ? <li className="text-muted-foreground">+{day.names.length - MAX_NAMES} more</li> : null}
          </ul>
        </>
      ) : null}
    </li>
  );
}

export function ExpiryTimeline({ days }: { days: TimelineDay[] }) {
  const due = days.filter((day) => day.count > 0);
  return (
    <div>
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((day) => (
          <DayCell key={day.date} day={day} />
        ))}
      </ol>
      {/* On a phone the cells are too narrow for names, so they are listed below. */}
      <ul className="mt-4 space-y-1.5 text-sm sm:hidden">
        {due.map((day) => (
          <li key={day.date} className="flex gap-2">
            <span className="w-14 shrink-0 text-muted-foreground">{day.label}</span>
            <span className="min-w-0">{day.names.join(", ")}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="What the colours mean">
        {(["URGENT", "USE_SOON", "FRESH"] as const).map((level) => (
          <li key={level} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-full", FRESHNESS_META[level].dotClass)} aria-hidden="true" />
            {FRESHNESS_META[level].label}: {FRESHNESS_META[level].hint.replace(" to the expiry date", "")}
          </li>
        ))}
      </ul>
    </div>
  );
}
