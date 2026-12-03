import { z } from "zod";
import { CATEGORIES, ITEM_STATUSES, LIMITS } from "@/lib/constants";
import { FRESHNESS_LEVELS } from "@/lib/freshness";

// The inventory list's filters: what they are, how they are read from a URL,
// and how they are written back into one.
//
// The filters live in the query string (/inventory?category=DAIRY&sort=...),
// so a refresh or a shared link shows the same list.
//
// There is no database code in this file, so the browser may import it too:
// the filter bar uses inventoryHref() to build its links.

export const ITEM_SORTS = ["expiry-asc", "expiry-desc"] as const;
export type ItemSort = (typeof ITEM_SORTS)[number];

const searchSchema = z.string().trim().max(LIMITS.nameMax);

/**
 * Strict: used by GET /api/food. An unknown value is a 400 error.
 */
export const itemListQuerySchema = z.object({
  search: searchSchema.optional(),
  category: z.enum(CATEGORIES).optional(),
  freshness: z.enum(FRESHNESS_LEVELS).optional(),
  status: z.enum(ITEM_STATUSES).default("ACTIVE"),
  sort: z.enum(ITEM_SORTS).default("expiry-asc"),
});

/**
 * Forgiving: used by the /inventory page. Somebody may type anything into
 * the address bar, so a value that is not understood is simply ignored.
 */
export const itemListPageQuerySchema = z.object({
  search: searchSchema.optional().catch(undefined),
  category: z.enum(CATEGORIES).optional().catch(undefined),
  freshness: z.enum(FRESHNESS_LEVELS).optional().catch(undefined),
  status: z.enum(ITEM_STATUSES).catch("ACTIVE"),
  sort: z.enum(ITEM_SORTS).catch("expiry-asc"),
});

export type ItemListFilters = Partial<z.infer<typeof itemListQuerySchema>>;

/**
 * The /inventory address for a set of filters. Defaults are left out, so the
 * plain list is just "/inventory".
 */
export function inventoryHref(filters: ItemListFilters): string {
  const params = new URLSearchParams();
  if (filters.status === "FINISHED") params.set("status", "FINISHED");
  if (filters.search) params.set("search", filters.search);
  if (filters.category) params.set("category", filters.category);
  if (filters.freshness) params.set("freshness", filters.freshness);
  if (filters.sort === "expiry-desc") params.set("sort", "expiry-desc");
  const query = params.toString();
  return query ? `/inventory?${query}` : "/inventory";
}

/** True when the list is narrowed by a search, a category or a freshness level. */
export function hasActiveFilters(filters: ItemListFilters): boolean {
  return Boolean(filters.search || filters.category || filters.freshness);
}
