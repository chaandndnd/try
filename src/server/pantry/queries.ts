import "server-only";
import { db } from "@/lib/db";
import type { NotificationType, WasteReason } from "@/lib/constants";
import { dateToIso, todayIso } from "@/lib/dates";
import { notFound } from "@/lib/errors";
import { FRESHNESS_LEVELS, type Freshness } from "@/lib/freshness";
import { toInventoryItem, type InventoryItem } from "@/server/shared/inventory";
import type { ItemListFilters } from "./list-filters";

// Food items: everything that READS them. Pantry owns this file.
//
//   listItems          the inventory list, with search, filters and sorting
//   countByFreshness   how many items are at each freshness level
//   findItemDetail     one item with its eaten and wasted history, or null
//   getItemDetail      the same, but a missing item is a "not found" error
//   getRecentNotifications   the latest reminders, for the dashboard preview
//
// Every function takes the signed-in user's id first and filters by it.
// An item that belongs to someone else is treated exactly like one that
// does not exist.

// ---------------------------------------------------------------------------
// The inventory list
// ---------------------------------------------------------------------------

/**
 * The user's items that are not deleted.
 *   status     ACTIVE (default, what is in the kitchen) or FINISHED (used up)
 *   search     part of the name, in any letter case
 *   category   one of CATEGORIES
 *   freshness  FRESH, USE_SOON, URGENT or EXPIRED
 *   sort       soonest expiry first (default) or latest expiry first
 *
 * Freshness is worked out from the expiry date and never stored, so that
 * filter is applied after the rows are read, with the same rule the badge uses.
 */
export async function listItems(
  userId: string,
  filters: ItemListFilters = {},
  today: string = todayIso(),
): Promise<InventoryItem[]> {
  const direction = filters.sort === "expiry-desc" ? "desc" : "asc";
  const rows = await db.foodItem.findMany({
    where: {
      userId,
      deletedAt: null,
      status: filters.status ?? "ACTIVE",
      category: filters.category,
      name: filters.search ? { contains: filters.search } : undefined,
    },
    orderBy: [{ expiryDate: direction }, { createdAt: direction }],
  });
  const items = rows.map((row) => toInventoryItem(row, today));
  return filters.freshness ? items.filter((item) => item.freshness === filters.freshness) : items;
}

/** How many of the given items are at each freshness level (for the filter chips). */
export function countByFreshness(items: InventoryItem[]): Record<Freshness, number> {
  const counts = Object.fromEntries(FRESHNESS_LEVELS.map((level) => [level, 0])) as Record<Freshness, number>;
  for (const item of items) counts[item.freshness] += 1;
  return counts;
}

// ---------------------------------------------------------------------------
// One item with its history
// ---------------------------------------------------------------------------

/** One line of an item's history: some of it was eaten, or some was wasted. */
export type HistoryEntry = {
  id: string;
  kind: "CONSUMED" | "WASTED";
  quantity: number;
  date: string; // YYYY-MM-DD, the day the user says it happened
  estimatedValueInr: number;
  beforeExpiry: boolean | null; // eaten on or before the expiry date (null for waste)
  rescued: boolean | null; // eaten with 0 to 2 days left (null for waste)
  reason: WasteReason | null; // why it was wasted (null for eaten)
  note: string | null;
  createdAt: string; // ISO timestamp, when the record was written
};

export type ItemDetail = {
  item: InventoryItem;
  history: HistoryEntry[]; // newest first
  canEditQuantity: boolean; // true only while there is no history
  finishedAt: string | null; // ISO timestamp, set when stock reached zero
};

/** Newest day first; two records on the same day go newest-written first. */
function byNewestFirst(a: HistoryEntry, b: HistoryEntry): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.createdAt < b.createdAt ? 1 : -1;
}

/**
 * One item with its history, or null when the user has no such item
 * (wrong id, deleted, or it belongs to someone else). Pages use this and
 * show the not-found page for null.
 */
export async function findItemDetail(
  userId: string,
  id: string,
  today: string = todayIso(),
): Promise<ItemDetail | null> {
  const row = await db.foodItem.findFirst({
    where: { id, userId, deletedAt: null },
    include: { consumptionRecords: { where: { userId } }, wasteRecords: { where: { userId } } },
  });
  if (!row) return null;

  const eaten: HistoryEntry[] = row.consumptionRecords.map((record) => ({
    id: record.id,
    kind: "CONSUMED",
    quantity: record.quantity,
    date: dateToIso(record.consumedOn),
    estimatedValueInr: record.estimatedValueInr,
    beforeExpiry: record.beforeExpiry,
    rescued: record.rescued,
    reason: null,
    note: null,
    createdAt: record.createdAt.toISOString(),
  }));
  const wasted: HistoryEntry[] = row.wasteRecords.map((record) => ({
    id: record.id,
    kind: "WASTED",
    quantity: record.quantity,
    date: dateToIso(record.wastedOn),
    estimatedValueInr: record.estimatedValueInr,
    beforeExpiry: null,
    rescued: null,
    reason: record.reason as WasteReason,
    note: record.note,
    createdAt: record.createdAt.toISOString(),
  }));
  const history = [...eaten, ...wasted].sort(byNewestFirst);

  return {
    item: toInventoryItem(row, today),
    history,
    canEditQuantity: history.length === 0,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

/** The same as findItemDetail, for the API: a missing item is a 404 error. */
export async function getItemDetail(userId: string, id: string, today: string = todayIso()): Promise<ItemDetail> {
  const detail = await findItemDetail(userId, id, today);
  if (!detail) throw notFound("Food item");
  return detail;
}

// ---------------------------------------------------------------------------
// Reminders, for the dashboard preview
// ---------------------------------------------------------------------------

/** One reminder in the shape the dashboard uses (context/contracts.md, section 6). */
export type NotificationDto = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  readAt: string | null; // ISO timestamp, null while unread
  createdAt: string; // ISO timestamp
  foodItemId: string;
  foodItemName: string;
};

/**
 * The user's latest reminders, newest first. Reminders for deleted items
 * are left out. (The full Notifications page uses listNotifications in
 * ./notifications.ts, which puts unread ones first.)
 */
export async function getRecentNotifications(userId: string, limit: number): Promise<NotificationDto[]> {
  const rows = await db.notification.findMany({
    where: { userId, foodItem: { deletedAt: null } },
    include: { foodItem: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.max(0, Math.floor(limit)),
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    message: row.message,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    foodItemId: row.foodItemId,
    foodItemName: row.foodItem.name,
  }));
}
