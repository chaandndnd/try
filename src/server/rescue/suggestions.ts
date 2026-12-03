import "server-only";
import { db } from "@/lib/db";
import type { Category } from "@/lib/constants";
import { addDays, isoToDate, todayIso } from "@/lib/dates";
import { getActiveItems } from "@/server/shared/inventory";
import { isUsable, namesOverlap, type MatcherItem } from "./matcher";

// Shopping suggestions: what the user is probably about to need.
//
// Two rules (brief, section 5):
//   LOW_STOCK          an active, not-expired item with 25% or less of what was bought
//   RECENTLY_FINISHED  an item that ran out in the last 14 days
// Left out: anything already pending on the shopping list, and any finished
// item whose name is back in stock. One suggestion per name.
//
// buildSuggestions() is pure so it can be tested without a database;
// getSuggestions() loads the data and calls it.

export const LOW_STOCK_SHARE = 0.25;
export const RECENTLY_FINISHED_DAYS = 14;

export type Suggestion = {
  name: string;
  quantity: number; // what to buy: the amount last bought
  unit: string;
  category: Category;
  reason: "LOW_STOCK" | "RECENTLY_FINISHED";
  /** One line for the user, for example "Only 0.2 L left". */
  detail: string;
};

export type SuggestionItem = {
  name: string;
  category: string;
  quantity: number;
  initialQuantity: number;
  unit: string;
};

type FinishedItem = SuggestionItem & { finishedAt: Date };

function alreadySuggested(list: Suggestion[], name: string): boolean {
  return list.some((suggestion) => namesOverlap(suggestion.name, name));
}

function lowStockSuggestions(active: (SuggestionItem & MatcherItem)[]): Suggestion[] {
  return active
    .filter((item) => isUsable(item) && item.initialQuantity > 0 && item.quantity <= item.initialQuantity * LOW_STOCK_SHARE)
    .map((item) => ({
      name: item.name,
      quantity: item.initialQuantity,
      unit: item.unit,
      category: item.category as Category,
      reason: "LOW_STOCK" as const,
      detail: `Only ${Math.round(item.quantity * 100) / 100} ${item.unit} left`,
    }));
}

/** Pure: turn the user's data into suggestions. */
export function buildSuggestions(input: {
  active: (SuggestionItem & MatcherItem)[];
  finished: FinishedItem[]; // already limited to the last 14 days
  pendingNames: string[];
}): Suggestion[] {
  const { active, finished, pendingNames } = input;
  const result: Suggestion[] = [];
  const onList = (name: string) => pendingNames.some((pending) => namesOverlap(pending, name));
  const inStock = (name: string) => active.some((item) => isUsable(item) && namesOverlap(item.name, name));

  for (const suggestion of lowStockSuggestions(active)) {
    if (!onList(suggestion.name) && !alreadySuggested(result, suggestion.name)) result.push(suggestion);
  }

  const newestFirst = [...finished].sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime());
  for (const item of newestFirst) {
    if (onList(item.name) || inStock(item.name) || alreadySuggested(result, item.name)) continue;
    result.push({
      name: item.name,
      quantity: item.initialQuantity,
      unit: item.unit,
      category: item.category as Category,
      reason: "RECENTLY_FINISHED",
      detail: "You finished this recently",
    });
  }
  return result;
}

/** Suggestions for the signed-in user. */
export async function getSuggestions(userId: string, today: string = todayIso()): Promise<Suggestion[]> {
  const cutoff = isoToDate(addDays(today, -RECENTLY_FINISHED_DAYS));
  const [active, finishedRows, pending] = await Promise.all([
    getActiveItems(userId, today),
    db.foodItem.findMany({
      where: { userId, status: "FINISHED", deletedAt: null, finishedAt: { gte: cutoff } },
    }),
    db.shoppingItem.findMany({ where: { userId, status: "PENDING" }, select: { name: true } }),
  ]);
  return buildSuggestions({
    active,
    finished: finishedRows.map((row) => ({
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      initialQuantity: row.initialQuantity,
      unit: row.unit,
      finishedAt: row.finishedAt ?? row.updatedAt,
    })),
    pendingNames: pending.map((row) => row.name),
  });
}
