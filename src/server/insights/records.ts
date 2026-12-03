import "server-only";
import type { Category, WasteReason } from "@/lib/constants";
import { dateToIso, isoToDate } from "@/lib/dates";
import { db } from "@/lib/db";

// Reads the eaten and wasted records in the shape the score and the charts
// need. Pantry writes these tables; insights only reads them.
//
// Units differ between items (litres, pieces, grams), so amounts cannot be
// added up directly. Instead each record is measured as a SHARE of its item:
//
//     share = record.quantity / item.initialQuantity
//
// Half a litre from a 1 L pack is 0.5; three eggs from a dozen is 0.25.
// A total of 2.0 therefore means "two whole items' worth".
//
// Records of deleted items are included: deleting an item hides it from the
// lists but its history still counts (context/contracts.md, section 5).

export type EatenRecord = {
  day: string; // consumedOn, YYYY-MM-DD
  share: number;
  valueInr: number; // estimatedValueInr, fixed when the record was written
  beforeExpiry: boolean;
  rescued: boolean;
  category: Category;
};

export type WastedRecord = {
  day: string; // wastedOn, YYYY-MM-DD
  share: number;
  valueInr: number;
  reason: WasteReason;
  category: Category;
};

/** An optional range of calendar days, both ends included. */
export type DayRange = { from?: string; to?: string };

export function shareOfItem(quantity: number, initialQuantity: number): number {
  return initialQuantity > 0 ? quantity / initialQuantity : 0;
}

function dateFilter(range: DayRange) {
  if (!range.from && !range.to) return undefined;
  return {
    ...(range.from ? { gte: isoToDate(range.from) } : {}),
    ...(range.to ? { lte: isoToDate(range.to) } : {}),
  };
}

export async function loadEaten(userId: string, range: DayRange = {}): Promise<EatenRecord[]> {
  const rows = await db.consumptionRecord.findMany({
    where: { userId, consumedOn: dateFilter(range) },
    orderBy: { consumedOn: "asc" },
    include: { foodItem: { select: { initialQuantity: true, category: true } } },
  });
  return rows.map((row) => ({
    day: dateToIso(row.consumedOn),
    share: shareOfItem(row.quantity, row.foodItem.initialQuantity),
    valueInr: row.estimatedValueInr,
    beforeExpiry: row.beforeExpiry,
    rescued: row.rescued,
    category: row.foodItem.category as Category,
  }));
}

export async function loadWasted(userId: string, range: DayRange = {}): Promise<WastedRecord[]> {
  const rows = await db.wasteRecord.findMany({
    where: { userId, wastedOn: dateFilter(range) },
    orderBy: { wastedOn: "asc" },
    include: { foodItem: { select: { initialQuantity: true, category: true } } },
  });
  return rows.map((row) => ({
    day: dateToIso(row.wastedOn),
    share: shareOfItem(row.quantity, row.foodItem.initialQuantity),
    valueInr: row.estimatedValueInr,
    reason: row.reason as WasteReason,
    category: row.foodItem.category as Category,
  }));
}

/** Add up one number over a list. */
export function sumOf<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((total, row) => total + pick(row), 0);
}
