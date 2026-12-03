// DEMO DATA: eight weeks of made-up kitchen history for the demo account.
//
// Nothing here is written straight into the points, score or chart tables.
// The history is "replayed" day by day through the same service functions the
// app uses when a person clicks a button:
//
//   createItem          adds the food item          (+5 points)
//   recordConsumption   "I ate this"                (+10, +5 for a rescue)
//   recordWaste         "I wasted this"             (no points)
//   addShoppingItem / updateShoppingItem            the shopping list
//
// So the demo account's points, achievements, savings and score are exactly
// what a real user would have earned by doing the same things.
//
// The one thing done by hand: every row written while replaying a day gets
// that day as its timestamp, so the charts show eight weeks and not a single
// day. All dates are counted back from today, so the demo never goes stale.

import type { Category, StorageLocation, Unit, WasteReason } from "../src/lib/constants";
import { addDays, isoToDate, todayIso } from "../src/lib/dates";
import { db } from "../src/lib/db";
import { createItem } from "../src/server/pantry/items";
import { recordConsumption, recordWaste } from "../src/server/pantry/records";
import { addShoppingItem, updateShoppingItem } from "../src/server/rescue/shopping";

type Use = { ago: number; kind: "eat"; quantity: number } | { ago: number; kind: "waste"; quantity: number; reason: WasteReason };

type DemoFood = {
  name: string;
  category: Category;
  quantity: number;
  unit: Unit;
  priceInr: number;
  storageLocation: StorageLocation;
  boughtAgo: number; // days before today
  expiresIn: number; // days after today (negative = already past)
  uses?: Use[];
  /** Put on the shopping list the day before and ticked off when bought. */
  fromShoppingList?: boolean;
};

const eat = (ago: number, quantity: number): Use => ({ ago, kind: "eat", quantity });
const waste = (ago: number, quantity: number, reason: WasteReason): Use => ({ ago, kind: "waste", quantity, reason });

// Food bought, used up or thrown away over the last eight weeks.
const PAST_FOOD: DemoFood[] = [
  { name: "Bread", category: "GRAINS", quantity: 1, unit: "pack", priceInr: 45, storageLocation: "PANTRY", boughtAgo: 56, expiresIn: -51, uses: [eat(54, 0.5), waste(50, 0.5, "EXPIRED")] },
  { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", priceInr: 66, storageLocation: "REFRIGERATOR", boughtAgo: 55, expiresIn: -51, uses: [eat(52, 1)] },
  { name: "Bananas", category: "FRUITS", quantity: 6, unit: "pcs", priceInr: 48, storageLocation: "PANTRY", boughtAgo: 49, expiresIn: -43, uses: [eat(47, 4), eat(44, 2)] },
  { name: "Curd", category: "DAIRY", quantity: 400, unit: "g", priceInr: 40, storageLocation: "REFRIGERATOR", boughtAgo: 48, expiresIn: -41, uses: [eat(45, 400)], fromShoppingList: true },
  { name: "Tomatoes", category: "VEGETABLES", quantity: 500, unit: "g", priceInr: 40, storageLocation: "REFRIGERATOR", boughtAgo: 47, expiresIn: -40, uses: [eat(43, 300), eat(41, 200)] },
  { name: "Spinach", category: "VEGETABLES", quantity: 1, unit: "bunch", priceInr: 30, storageLocation: "REFRIGERATOR", boughtAgo: 40, expiresIn: -37, uses: [waste(36, 1, "SPOILED")] },
  { name: "Eggs", category: "DAIRY", quantity: 12, unit: "pcs", priceInr: 84, storageLocation: "REFRIGERATOR", boughtAgo: 39, expiresIn: -25, uses: [eat(35, 6), eat(30, 6)] },
  { name: "Paneer", category: "DAIRY", quantity: 200, unit: "g", priceInr: 95, storageLocation: "REFRIGERATOR", boughtAgo: 34, expiresIn: -28, uses: [eat(29, 200)] },
  { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", priceInr: 66, storageLocation: "REFRIGERATOR", boughtAgo: 33, expiresIn: -29, uses: [eat(31, 1)] },
  { name: "Apples", category: "FRUITS", quantity: 6, unit: "pcs", priceInr: 150, storageLocation: "REFRIGERATOR", boughtAgo: 30, expiresIn: -20, uses: [eat(27, 3), eat(22, 3)], fromShoppingList: true },
  { name: "Chicken curry cut", category: "MEAT", quantity: 500, unit: "g", priceInr: 170, storageLocation: "REFRIGERATOR", boughtAgo: 27, expiresIn: -24, uses: [eat(25, 500)] },
  { name: "Bread", category: "GRAINS", quantity: 1, unit: "pack", priceInr: 45, storageLocation: "PANTRY", boughtAgo: 24, expiresIn: -19, uses: [eat(22, 0.5), waste(18, 0.5, "EXPIRED")] },
  { name: "Carrots", category: "VEGETABLES", quantity: 500, unit: "g", priceInr: 35, storageLocation: "REFRIGERATOR", boughtAgo: 20, expiresIn: -10, uses: [eat(16, 250), eat(12, 250)], fromShoppingList: true },
  { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", priceInr: 66, storageLocation: "REFRIGERATOR", boughtAgo: 17, expiresIn: -13, uses: [eat(14, 1)] },
  { name: "Curd", category: "DAIRY", quantity: 400, unit: "g", priceInr: 40, storageLocation: "REFRIGERATOR", boughtAgo: 13, expiresIn: -6, uses: [eat(9, 400)], fromShoppingList: true },
  { name: "Potatoes", category: "VEGETABLES", quantity: 1, unit: "kg", priceInr: 40, storageLocation: "PANTRY", boughtAgo: 12, expiresIn: 8, uses: [eat(10, 0.5), eat(6, 0.5)], fromShoppingList: true },
  { name: "Capsicum", category: "VEGETABLES", quantity: 250, unit: "g", priceInr: 30, storageLocation: "REFRIGERATOR", boughtAgo: 9, expiresIn: -3, uses: [eat(5, 250)], fromShoppingList: true },
  { name: "Bananas", category: "FRUITS", quantity: 6, unit: "pcs", priceInr: 48, storageLocation: "PANTRY", boughtAgo: 8, expiresIn: -3, uses: [eat(4, 6)] },
];

// What is in the kitchen today: a spread of Fresh, Use Soon, Urgent and Expired.
const KITCHEN_TODAY: DemoFood[] = [
  { name: "Basmati rice", category: "GRAINS", quantity: 2, unit: "kg", priceInr: 260, storageLocation: "PANTRY", boughtAgo: 20, expiresIn: 180, uses: [eat(11, 0.5)] },
  { name: "Cheese", category: "DAIRY", quantity: 200, unit: "g", priceInr: 130, storageLocation: "REFRIGERATOR", boughtAgo: 7, expiresIn: 14, uses: [eat(3, 150)] },
  { name: "Orange juice", category: "BEVERAGES", quantity: 1, unit: "L", priceInr: 120, storageLocation: "REFRIGERATOR", boughtAgo: 6, expiresIn: 12 },
  { name: "Bread", category: "GRAINS", quantity: 1, unit: "pack", priceInr: 45, storageLocation: "PANTRY", boughtAgo: 5, expiresIn: -1 },
  { name: "Eggs", category: "DAIRY", quantity: 12, unit: "pcs", priceInr: 84, storageLocation: "REFRIGERATOR", boughtAgo: 4, expiresIn: 10, uses: [eat(2, 4)] },
  { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", priceInr: 66, storageLocation: "REFRIGERATOR", boughtAgo: 3, expiresIn: 1 },
  { name: "Spinach", category: "VEGETABLES", quantity: 1, unit: "bunch", priceInr: 30, storageLocation: "REFRIGERATOR", boughtAgo: 2, expiresIn: 2 },
  { name: "Bananas", category: "FRUITS", quantity: 6, unit: "pcs", priceInr: 48, storageLocation: "PANTRY", boughtAgo: 2, expiresIn: 3 },
  { name: "Paneer", category: "DAIRY", quantity: 200, unit: "g", priceInr: 95, storageLocation: "REFRIGERATOR", boughtAgo: 1, expiresIn: 5 },
  { name: "Tomatoes", category: "VEGETABLES", quantity: 500, unit: "g", priceInr: 40, storageLocation: "REFRIGERATOR", boughtAgo: 1, expiresIn: 6 },
  { name: "Chicken breast", category: "MEAT", quantity: 500, unit: "g", priceInr: 180, storageLocation: "FREEZER", boughtAgo: 1, expiresIn: 20 },
];

// Still to buy, so the shopping page is not empty.
const TO_BUY = [
  { name: "Onions", quantity: 1, unit: "kg" as Unit, category: "VEGETABLES" as Category },
  { name: "Whole wheat flour", quantity: 1, unit: "kg" as Unit, category: "GRAINS" as Category },
];

/** One thing that happened on one day. */
type Step = { ago: number; order: number; run: (day: string) => Promise<void> };

/** Give every row written since `since` the timestamp of the replayed day. */
async function stampRows(userId: string, since: Date, day: string) {
  const at = new Date(isoToDate(day).getTime() + 12 * 60 * 60 * 1000); // midday
  const fresh = { userId, createdAt: { gte: since } };
  await db.foodItem.updateMany({ where: fresh, data: { createdAt: at } });
  await db.foodItem.updateMany({ where: { userId, finishedAt: { gte: since } }, data: { finishedAt: at } });
  await db.consumptionRecord.updateMany({ where: fresh, data: { createdAt: at } });
  await db.wasteRecord.updateMany({ where: fresh, data: { createdAt: at } });
  await db.ecoPointsTransaction.updateMany({ where: fresh, data: { createdAt: at } });
  await db.shoppingItem.updateMany({ where: fresh, data: { createdAt: at } });
  await db.shoppingItem.updateMany({ where: { userId, purchasedAt: { gte: since } }, data: { purchasedAt: at } });
  await db.userAchievement.updateMany({ where: { userId, unlockedAt: { gte: since } }, data: { unlockedAt: at } });
}

/** Replays the demo history for one user. Returns how many things happened. */
export async function seedDemoHistory(userId: string): Promise<number> {
  const today = todayIso();
  const startedAt = new Date();
  const steps: Step[] = [];

  for (const food of [...PAST_FOOD, ...KITCHEN_TODAY]) {
    let itemId = "";
    let shoppingId = "";

    if (food.fromShoppingList) {
      steps.push({
        ago: food.boughtAgo + 1,
        order: 0,
        run: async (day) => {
          const added = await addShoppingItem(
            userId,
            { name: food.name, quantity: food.quantity, unit: food.unit, category: food.category, source: "MANUAL" },
            day,
          );
          shoppingId = added.id;
        },
      });
    }

    steps.push({
      ago: food.boughtAgo,
      order: 1,
      run: async (day) => {
        if (shoppingId) await updateShoppingItem(userId, shoppingId, { status: "PURCHASED" });
        const created = await createItem(userId, {
          name: food.name,
          category: food.category,
          quantity: food.quantity,
          unit: food.unit,
          purchaseDate: day,
          expiryDate: addDays(today, food.expiresIn),
          storageLocation: food.storageLocation,
          priceInr: food.priceInr,
          notes: undefined,
        });
        itemId = created.item.id;
      },
    });

    for (const use of food.uses ?? []) {
      steps.push({
        ago: use.ago,
        order: 2,
        run: async (day) => {
          if (use.kind === "eat") {
            await recordConsumption(userId, { foodItemId: itemId, quantity: use.quantity, date: day }, day);
          } else {
            await recordWaste(userId, { foodItemId: itemId, quantity: use.quantity, date: day, reason: use.reason }, day);
          }
        },
      });
    }
  }

  for (const item of TO_BUY) {
    steps.push({
      ago: 1,
      order: 3,
      run: async (day) => {
        await addShoppingItem(userId, { ...item, source: "MANUAL" }, day);
      },
    });
  }

  // Oldest day first; within a day: list, buy, use.
  steps.sort((a, b) => b.ago - a.ago || a.order - b.order);

  let index = 0;
  while (index < steps.length) {
    const ago = steps[index].ago;
    const day = addDays(today, -ago);
    while (index < steps.length && steps[index].ago === ago) {
      await steps[index].run(day);
      index += 1;
    }
    await stampRows(userId, startedAt, day);
  }
  return steps.length;
}
