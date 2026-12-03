import { daysBetween, isoToDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { round2 } from "@/lib/format";
import { unitPrice } from "@/server/shared/inventory";
import { ACHIEVEMENTS } from "../../../prisma/data/achievements";

// Helpers used only by the insights tests (nothing in the app imports this).
//
// The shared factories in tests/helpers/factories.ts build rows relative to
// the real "today". Scores, weeks and charts need FIXED calendar dates so a
// test gives the same answer on any day, so these builders take exact dates.
// Records are written the way the contract says pantry writes them
// (context/contracts.md, section 5).

/**
 * The test database is built from the migrations only, so the achievement
 * catalogue is empty. Tests that need it load it here and remove it again
 * afterwards, so other test files see the database as they expect it.
 */
export async function loadAchievementCatalogue(): Promise<void> {
  for (const [position, achievement] of ACHIEVEMENTS.entries()) {
    await db.achievement.upsert({
      where: { code: achievement.code },
      create: { ...achievement, position },
      update: { ...achievement, position },
    });
  }
}

export async function removeAchievementCatalogue(): Promise<void> {
  await db.achievement.deleteMany({});
}

/**
 * Move an account's creation day into the past. A zero-waste week only counts
 * from the account's first day, so tests about past weeks need an older account.
 */
export async function createdOn(userId: string, day: string): Promise<void> {
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  // Midday local time, so the calendar day is the same in every time zone.
  await db.user.update({ where: { id: userId }, data: { createdAt: new Date(year, month - 1, dayOfMonth, 12) } });
}

type ItemOptions = {
  name?: string;
  category?: string;
  quantity?: number;
  unit?: string;
  priceInr?: number;
  purchaseDate?: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD
};

/** A food item with exact dates. Defaults: 1 L of milk for Rs 60. */
export async function makeItem(userId: string, options: ItemOptions = {}) {
  const quantity = options.quantity ?? 1;
  return db.foodItem.create({
    data: {
      userId,
      name: options.name ?? "Milk",
      category: options.category ?? "DAIRY",
      quantity,
      initialQuantity: quantity,
      unit: options.unit ?? "L",
      purchaseDate: isoToDate(options.purchaseDate ?? "2026-10-01"),
      expiryDate: isoToDate(options.expiryDate ?? "2026-12-31"),
      storageLocation: "REFRIGERATOR",
      priceInr: options.priceInr ?? 60,
    },
  });
}

type ItemRow = Awaited<ReturnType<typeof makeItem>>;

/** A consumption record on an exact day. Does not change the item's stock. */
export async function eat(userId: string, item: ItemRow, on: string, quantity: number = item.initialQuantity) {
  const daysLeft = daysBetween(on, item.expiryDate.toISOString().slice(0, 10));
  return db.consumptionRecord.create({
    data: {
      userId,
      foodItemId: item.id,
      quantity,
      consumedOn: isoToDate(on),
      daysLeft,
      beforeExpiry: daysLeft >= 0,
      rescued: daysLeft >= 0 && daysLeft <= 2,
      estimatedValueInr: round2(quantity * unitPrice(item)),
    },
  });
}

/** A waste record on an exact day. Does not change the item's stock. */
export async function waste(
  userId: string,
  item: ItemRow,
  on: string,
  options: { quantity?: number; reason?: string } = {},
) {
  const quantity = options.quantity ?? item.initialQuantity;
  return db.wasteRecord.create({
    data: {
      userId,
      foodItemId: item.id,
      quantity,
      wastedOn: isoToDate(on),
      reason: options.reason ?? "EXPIRED",
      estimatedValueInr: round2(quantity * unitPrice(item)),
    },
  });
}

/** Mark an item as used up, the way pantry does when stock reaches zero. */
export async function finish(item: ItemRow) {
  return db.foodItem.update({
    where: { id: item.id },
    data: { status: "FINISHED", quantity: 0, finishedAt: new Date() },
  });
}

/** Every points transaction a user has, oldest first. */
export async function pointsRows(userId: string) {
  return db.ecoPointsTransaction.findMany({ where: { userId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
}
