import "server-only";
import type { FoodItem } from "@prisma/client";
import { db } from "@/lib/db";
import type { Category, ItemStatus, StorageLocation } from "@/lib/constants";
import { dateToIso, daysUntil, todayIso } from "@/lib/dates";
import { freshnessFromDaysLeft, type Freshness } from "@/lib/freshness";

// The one shape every part of the app uses for a food item: the stored row
// plus the two values worked out from its expiry date.

export type InventoryItem = {
  id: string;
  name: string;
  category: Category;
  quantity: number;
  initialQuantity: number;
  unit: string;
  purchaseDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  storageLocation: StorageLocation;
  priceInr: number;
  notes: string | null;
  status: ItemStatus;
  createdAt: string; // ISO timestamp
  daysLeft: number; // 0 = expires today, negative = date has passed
  freshness: Freshness;
};

export function toInventoryItem(row: FoodItem, today: string = todayIso()): InventoryItem {
  const expiryDate = dateToIso(row.expiryDate);
  const daysLeft = daysUntil(expiryDate, today);
  return {
    id: row.id,
    name: row.name,
    category: row.category as Category,
    quantity: row.quantity,
    initialQuantity: row.initialQuantity,
    unit: row.unit,
    purchaseDate: dateToIso(row.purchaseDate),
    expiryDate,
    storageLocation: row.storageLocation as StorageLocation,
    priceInr: row.priceInr,
    notes: row.notes,
    status: row.status as ItemStatus,
    createdAt: row.createdAt.toISOString(),
    daysLeft,
    freshness: freshnessFromDaysLeft(daysLeft),
  };
}

/**
 * Everything the user currently has: not finished, not deleted.
 * Soonest expiry first. Expired items ARE included (they are still in the
 * kitchen); callers that must skip them filter on `freshness`.
 */
export async function getActiveItems(userId: string, today: string = todayIso()): Promise<InventoryItem[]> {
  const rows = await db.foodItem.findMany({
    where: { userId, status: "ACTIVE", deletedAt: null },
    orderBy: [{ expiryDate: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => toInventoryItem(row, today));
}

/** Price of one unit of an item, used for savings and waste estimates. */
export function unitPrice(item: { priceInr: number; initialQuantity: number }): number {
  return item.initialQuantity > 0 ? item.priceInr / item.initialQuantity : 0;
}
