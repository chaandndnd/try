import Link from "next/link";
import { DIET_OPTIONS, TIME_OPTIONS, type FiltersQuery } from "@/server/rescue/filters";
import { cn } from "@/lib/utils";

// The diet and cooking-time filters on the Rescue page. Each choice is a link
// to /rescue?diet=…&time=…, so the filter lives in the URL: it survives a
// refresh, works with the back button and needs no client-side code.

function href(query: FiltersQuery): string {
  const params = new URLSearchParams();
  if (query.diet !== "ALL") params.set("diet", query.diet);
  if (query.time !== "any") params.set("time", query.time);
  const text = params.toString();
  return text ? `/rescue?${text}` : "/rescue";
}

function Pill({ active, to, children }: { active: boolean; to: string; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "border-forest bg-forest text-white"
          : "border-border bg-white text-foreground hover:border-forest/40 hover:bg-sage/50",
      )}
    >
      {children}
    </Link>
  );
}

export function RescueFilters({ query }: { query: FiltersQuery }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6" data-testid="rescue-filters">
      <nav aria-label="Diet" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0">
        {DIET_OPTIONS.map((option) => (
          <Pill key={option.value} active={query.diet === option.value} to={href({ ...query, diet: option.value })}>
            {option.label}
          </Pill>
        ))}
      </nav>
      <nav aria-label="Cooking time" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0">
        {TIME_OPTIONS.map((option) => (
          <Pill key={option.value} active={query.time === option.value} to={href({ ...query, time: option.value })}>
            {option.label}
          </Pill>
        ))}
      </nav>
    </div>
  );
}
