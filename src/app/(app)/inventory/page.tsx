import { PackageCheck, Plus, Refrigerator, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FinishedBadge } from "@/components/pantry/finished-badge";
import { InventoryFilters } from "@/components/pantry/inventory-filters";
import { EmptyState } from "@/components/shared/empty-state";
import { FoodTile } from "@/components/shared/food-tile";
import { FreshnessBadge } from "@/components/shared/freshness-badge";
import { PageHeader } from "@/components/shared/page-header";
import { SafetyNote } from "@/components/shared/safety-note";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { describeDaysLeft, formatDayMonth } from "@/lib/dates";
import { formatAmount, pluralize } from "@/lib/format";
import { hasActiveFilters, inventoryHref, itemListPageQuerySchema } from "@/server/pantry/list-filters";
import { countByFreshness, listItems } from "@/server/pantry/queries";
import type { InventoryItem } from "@/server/shared/inventory";

// /inventory: everything the user is tracking.
//
// The filters (search, category, freshness, sort, kitchen or finished) are
// read from the query string, so the address alone decides what is shown.
// The controls in <InventoryFilters> only navigate to a new address.

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage(props: PageProps<"/inventory">) {
  const user = await requireUser();
  const filters = itemListPageQuerySchema.parse(await props.searchParams);
  const showingFinished = filters.status === "FINISHED";
  const filtered = hasActiveFilters(filters);

  const items = await listItems(user.id, filters);
  // The chips show how many items each freshness level has, so count them
  // with every filter applied except the freshness one.
  const counts = countByFreshness(await listItems(user.id, { ...filters, freshness: undefined }));

  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Your kitchen"
        description="Everything you are tracking. Open an item to see its history or to record what happened to it."
        actions={
          <Button asChild>
            <Link href="/inventory/new">
              <Plus aria-hidden="true" />
              Add food
            </Link>
          </Button>
        }
      />

      <InventoryFilters filters={filters} counts={counts} />

      {items.length === 0 ? (
        <div className="surface mt-6">
          <NothingToShow filtered={filtered} showingFinished={showingFinished} clearHref={clearFiltersHref(filters)} />
        </div>
      ) : (
        <>
          <p className="mt-6 mb-3 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <span>
              {pluralize(items.length, "item")}
              {showingFinished ? " finished" : filtered ? " match" : " in your kitchen"}
            </span>
            {filtered ? (
              <Link href={clearFiltersHref(filters)} className="font-medium text-forest underline-offset-4 hover:underline">
                Clear filters
              </Link>
            ) : null}
          </p>
          <ul aria-label="Food items" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {items.map((item) => (
              <li key={item.id}>
                <ItemTile item={item} />
              </li>
            ))}
          </ul>
          {showingFinished ? null : <SafetyNote className="mt-6" />}
        </>
      )}
    </>
  );
}

/** The same view and sort order, without search, category or freshness. */
function clearFiltersHref(filters: { status?: "ACTIVE" | "FINISHED"; sort?: "expiry-asc" | "expiry-desc" }): string {
  return inventoryHref({ status: filters.status, sort: filters.sort });
}

function ItemTile({ item }: { item: InventoryItem }) {
  const finished = item.status === "FINISHED";
  return (
    <FoodTile
      href={`/inventory/${item.id}`}
      name={item.name}
      category={item.category}
      caption={
        finished
          ? `Nothing left · bought ${formatDayMonth(item.purchaseDate)}`
          : `${formatAmount(item.quantity, item.unit)} · ${describeDaysLeft(item.daysLeft)}`
      }
      badge={finished ? <FinishedBadge /> : <FreshnessBadge freshness={item.freshness} />}
    />
  );
}

/** The three reasons a list can be empty, each with its own next step. */
function NothingToShow({
  filtered,
  showingFinished,
  clearHref,
}: {
  filtered: boolean;
  showingFinished: boolean;
  clearHref: string;
}) {
  if (filtered) {
    return (
      <EmptyState
        icon={SearchX}
        title="Nothing matches"
        description="No items fit this search and these filters. Try a different word, or clear the filters."
        action={
          <Button asChild variant="outline">
            <Link href={clearHref}>Clear filters</Link>
          </Button>
        }
      />
    );
  }
  if (showingFinished) {
    return (
      <EmptyState
        icon={PackageCheck}
        title="Nothing finished yet"
        description="When you use up an item completely it moves here, and its history stays with it."
      />
    );
  }
  return (
    <EmptyState
      icon={Refrigerator}
      title="Nothing here yet"
      description="Add the first thing from your fridge or pantry to start tracking it."
      action={
        <Button asChild>
          <Link href="/inventory/new">Add food</Link>
        </Button>
      }
    />
  );
}
