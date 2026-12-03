"use client";

import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORIES, CATEGORY_LABELS, type Category } from "@/lib/constants";
import { FRESHNESS_LEVELS, FRESHNESS_META, type Freshness } from "@/lib/freshness";
import { cn } from "@/lib/utils";
import { inventoryHref, type ItemListFilters } from "@/server/pantry/list-filters";

// The controls above the inventory list: kitchen / finished switch, search,
// category, sort order and the freshness chips.
//
// Nothing is kept in component state. Every control is a link (or navigates
// like one) to /inventory with a different query string, and the server
// renders the list for that address. That is why a refresh keeps the filters.

const ALL_CATEGORIES = "ALL"; // the Select needs a non-empty value for "no filter"

export function InventoryFilters({
  filters,
  counts,
}: {
  filters: ItemListFilters;
  counts: Record<Freshness, number>; // items per freshness level, before the freshness filter
}) {
  const router = useRouter();
  const showingFinished = filters.status === "FINISHED";
  const soonestFirst = filters.sort !== "expiry-desc";
  const total = FRESHNESS_LEVELS.reduce((sum, level) => sum + counts[level], 0);

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = String(new FormData(event.currentTarget).get("search") ?? "").trim();
    router.push(inventoryHref({ ...filters, search: search || undefined }));
  }

  function onCategory(value: string) {
    const category = value === ALL_CATEGORIES ? undefined : (value as Category);
    router.push(inventoryHref({ ...filters, category }));
  }

  return (
    <div className="surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <nav aria-label="Inventory view" className="inline-flex w-fit shrink-0 rounded-full bg-muted p-1">
          <ViewLink href={inventoryHref({ ...filters, status: "ACTIVE" })} active={!showingFinished}>
            In your kitchen
          </ViewLink>
          <ViewLink
            href={inventoryHref({ ...filters, status: "FINISHED", freshness: undefined })}
            active={showingFinished}
          >
            Finished
          </ViewLink>
        </nav>

        <form onSubmit={onSearch} role="search" className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            // The key resets the box when the search in the address changes (for example "Clear filters").
            key={filters.search ?? ""}
            name="search"
            defaultValue={filters.search ?? ""}
            placeholder="Search by name"
            aria-label="Search by name"
            enterKeyHint="search"
            autoComplete="off"
            className="rounded-full pr-10 pl-10"
          />
          {filters.search ? (
            <Link
              href={inventoryHref({ ...filters, search: undefined })}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-4" aria-hidden="true" />
            </Link>
          ) : null}
        </form>

        <div className="flex gap-3">
          <Select value={filters.category ?? ALL_CATEGORIES} onValueChange={onCategory}>
            <SelectTrigger aria-label="Category" className="min-w-40 flex-1 rounded-full lg:w-44 lg:flex-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
              {CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button asChild variant="outline" className="h-11 shrink-0 bg-card px-4">
            <Link
              href={inventoryHref({ ...filters, sort: soonestFirst ? "expiry-desc" : "expiry-asc" })}
              title="Sorted by expiry date. Click to reverse the order."
            >
              {soonestFirst ? (
                <ArrowUpNarrowWide aria-hidden="true" />
              ) : (
                <ArrowDownWideNarrow aria-hidden="true" />
              )}
              {soonestFirst ? "Soonest first" : "Latest first"}
            </Link>
          </Button>
        </div>
      </div>

      {showingFinished ? null : (
        <nav aria-label="Filter by freshness" className="mt-4 flex flex-wrap gap-2">
          <FreshnessChip
            href={inventoryHref({ ...filters, freshness: undefined })}
            active={!filters.freshness}
            label="All"
            count={total}
          />
          {FRESHNESS_LEVELS.map((level) => (
            <FreshnessChip
              key={level}
              href={inventoryHref({ ...filters, freshness: level })}
              active={filters.freshness === level}
              label={FRESHNESS_META[level].label}
              count={counts[level]}
              dotClass={FRESHNESS_META[level].dotClass}
            />
          ))}
        </nav>
      )}
    </div>
  );
}

/** One half of the "In your kitchen / Finished" switch. */
function ViewLink({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        active ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

/** A freshness filter pill: the label, and how many items it would show. */
function FreshnessChip({
  href,
  active,
  label,
  count,
  dotClass,
}: {
  href: string;
  active: boolean;
  label: string;
  count: number;
  dotClass?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "border-forest bg-forest text-cream"
          : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {dotClass && !active ? <span className={cn("size-2 rounded-full", dotClass)} aria-hidden="true" /> : null}
      {label}{" "}
      <span className={cn("text-xs tabular-nums", active ? "text-cream/75" : "text-muted-foreground")}>{count}</span>
    </Link>
  );
}
