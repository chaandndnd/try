import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { addDays, isoToDate, todayIso } from "@/lib/dates";

// Small builders for test data. Every test makes its own users, so tests
// never see each other's rows even though they share one database file.

export async function createTestUser(name = "Test User") {
  return db.user.create({
    data: {
      name,
      email: `user-${randomUUID()}@test.local`,
      passwordHash: "not-a-real-hash",
    },
  });
}

/** A food item expiring `expiresIn` days from today (negative = already expired). */
export async function createTestItem(
  userId: string,
  overrides: Partial<{
    name: string;
    category: string;
    quantity: number;
    unit: string;
    expiresIn: number;
    boughtAgo: number;
    storageLocation: string;
    priceInr: number;
  }> = {},
) {
  const today = todayIso();
  const quantity = overrides.quantity ?? 1;
  return db.foodItem.create({
    data: {
      userId,
      name: overrides.name ?? "Milk",
      category: overrides.category ?? "DAIRY",
      quantity,
      initialQuantity: quantity,
      unit: overrides.unit ?? "L",
      purchaseDate: isoToDate(addDays(today, -(overrides.boughtAgo ?? 1))),
      expiryDate: isoToDate(addDays(today, overrides.expiresIn ?? 5)),
      storageLocation: overrides.storageLocation ?? "REFRIGERATOR",
      priceInr: overrides.priceInr ?? 60,
    },
  });
}

type ItemRow = Awaited<ReturnType<typeof createTestItem>>;

/**
 * A consumption record written the way the contract says pantry writes it
 * (context/contracts.md, section 5). `daysAgo` is when it was eaten.
 * Does NOT change the item's stock: use it to test code that reads records.
 */
export async function createTestConsumption(
  userId: string,
  item: ItemRow,
  options: { quantity?: number; daysAgo?: number } = {},
) {
  const quantity = options.quantity ?? item.quantity;
  const consumedOn = addDays(todayIso(), -(options.daysAgo ?? 0));
  const daysLeft = Math.round((item.expiryDate.getTime() - isoToDate(consumedOn).getTime()) / 86_400_000);
  const unitPrice = item.initialQuantity > 0 ? item.priceInr / item.initialQuantity : 0;
  return db.consumptionRecord.create({
    data: {
      userId,
      foodItemId: item.id,
      quantity,
      consumedOn: isoToDate(consumedOn),
      daysLeft,
      beforeExpiry: daysLeft >= 0,
      rescued: daysLeft >= 0 && daysLeft <= 2,
      estimatedValueInr: Math.round(quantity * unitPrice * 100) / 100,
    },
  });
}

/** A waste record, written the way the contract says pantry writes it. */
export async function createTestWaste(
  userId: string,
  item: ItemRow,
  options: { quantity?: number; daysAgo?: number; reason?: string } = {},
) {
  const quantity = options.quantity ?? item.quantity;
  const unitPrice = item.initialQuantity > 0 ? item.priceInr / item.initialQuantity : 0;
  return db.wasteRecord.create({
    data: {
      userId,
      foodItemId: item.id,
      quantity,
      wastedOn: isoToDate(addDays(todayIso(), -(options.daysAgo ?? 0))),
      reason: options.reason ?? "EXPIRED",
      estimatedValueInr: Math.round(quantity * unitPrice * 100) / 100,
    },
  });
}
