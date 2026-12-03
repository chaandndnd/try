import { describe, expect, it } from "vitest";
import { createTestItem, createTestUser } from "@tests/helpers/factories";
import { addDays, todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { createItem, foodItemInputSchema } from "@/server/pantry/items";
import { getActiveItems, unitPrice } from "@/server/shared/inventory";

const today = todayIso();
const validInput = {
  name: "Milk",
  category: "DAIRY",
  quantity: 1,
  unit: "L",
  purchaseDate: today,
  expiryDate: addDays(today, 1),
  storageLocation: "REFRIGERATOR",
  priceInr: 66,
} as const;

describe("adding a food item", () => {
  it("saves the item for the user and marks milk expiring tomorrow as Urgent", async () => {
    const user = await createTestUser();
    const { item } = await createItem(user.id, foodItemInputSchema.parse(validInput));
    expect(item).toMatchObject({ name: "Milk", quantity: 1, daysLeft: 1, freshness: "URGENT", status: "ACTIVE" });
    const row = await db.foodItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(row.userId).toBe(user.id);
    expect(row.initialQuantity).toBe(1);
  });

  it.each([
    ["zero quantity", { quantity: 0 }, "quantity"],
    ["negative quantity", { quantity: -2 }, "quantity"],
    ["negative price", { priceInr: -1 }, "priceInr"],
    ["expiry before purchase", { expiryDate: addDays(today, -1) }, "expiryDate"],
    ["an impossible date", { expiryDate: "2026-02-30" }, "expiryDate"],
    ["an unknown category", { category: "CANDY" }, "category"],
    ["an unknown storage location", { storageLocation: "GARAGE" }, "storageLocation"],
    ["a blank name", { name: "   " }, "name"],
  ])("rejects %s", (_label, change, field) => {
    const result = foodItemInputSchema.safeParse({ ...validInput, ...change });
    expect(result.success).toBe(false);
    expect(result.error!.issues.map((issue) => issue.path[0])).toContain(field);
  });
});

describe("reading the inventory", () => {
  it("returns only the signed-in user's active items, soonest expiry first", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    await createTestItem(asha.id, { name: "Rice", expiresIn: 90 });
    await createTestItem(asha.id, { name: "Milk", expiresIn: 1 });
    await createTestItem(ravi.id, { name: "Ravi's paneer", expiresIn: 2 });
    const finished = await createTestItem(asha.id, { name: "Old juice" });
    await db.foodItem.update({ where: { id: finished.id }, data: { status: "FINISHED", quantity: 0 } });
    const deleted = await createTestItem(asha.id, { name: "Deleted bread" });
    await db.foodItem.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });

    const items = await getActiveItems(asha.id);
    expect(items.map((item) => item.name)).toEqual(["Milk", "Rice"]);
  });

  it("works out the price of one unit", () => {
    expect(unitPrice({ priceInr: 120, initialQuantity: 6 })).toBe(20);
    expect(unitPrice({ priceInr: 120, initialQuantity: 0 })).toBe(0);
  });
});
