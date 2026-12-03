import { describe, expect, it } from "vitest";
import {
  createTestConsumption,
  createTestItem,
  createTestUser,
  createTestWaste,
} from "@tests/helpers/factories";
import { addDays, isoToDate, todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  createItem,
  deleteItem,
  foodItemInputSchema,
  foodItemUpdateSchema,
  updateItem,
} from "@/server/pantry/items";
import {
  hasActiveFilters,
  inventoryHref,
  itemListPageQuerySchema,
  itemListQuerySchema,
} from "@/server/pantry/list-filters";
import { countByFreshness, findItemDetail, getItemDetail, listItems } from "@/server/pantry/queries";

// Tests for the item services: list (search, filters, sort), detail with
// history, edit, soft delete, and the "another user's item is not found" rule.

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

/** Runs the promise and returns the AppError it rejects with. */
async function rejection(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("Expected the call to be rejected, but it succeeded");
}

describe("adding an item (AC-12)", () => {
  it("stores every field and rounds quantity and price to 2 decimals", async () => {
    const user = await createTestUser();
    const input = foodItemInputSchema.parse({
      ...validInput,
      quantity: 1.239,
      priceInr: 66.666,
      notes: "  top shelf  ",
    });
    const { item } = await createItem(user.id, input);
    expect(item).toMatchObject({
      name: "Milk",
      category: "DAIRY",
      quantity: 1.24,
      initialQuantity: 1.24,
      unit: "L",
      purchaseDate: today,
      expiryDate: addDays(today, 1),
      storageLocation: "REFRIGERATOR",
      priceInr: 66.67,
      notes: "top shelf",
      status: "ACTIVE",
    });
  });

  it.each([
    ["zero quantity", { quantity: 0 }, "quantity", "Quantity must be more than 0"],
    ["negative quantity", { quantity: -1 }, "quantity", "Quantity must be more than 0"],
    ["a quantity that rounds to zero", { quantity: 0.001 }, "quantity", "Quantity must be at least 0.01"],
    ["negative price", { priceInr: -5 }, "priceInr", "Price cannot be negative"],
    [
      "expiry before purchase",
      { expiryDate: addDays(today, -1) },
      "expiryDate",
      "Expiry date cannot be before the purchase date",
    ],
    ["an unknown category", { category: "CANDY" }, "category", "Choose a category"],
    ["an unknown storage location", { storageLocation: "GARAGE" }, "storageLocation", "Choose where it is stored"],
    ["an unknown unit", { unit: "barrel" }, "unit", "Choose a unit"],
  ])("rejects %s with a message on that field", (_label, change, field, message) => {
    for (const schema of [foodItemInputSchema, foodItemUpdateSchema]) {
      const result = schema.safeParse({ ...validInput, ...change });
      expect(result.success).toBe(false);
      const issue = result.error!.issues.find((entry) => entry.path[0] === field);
      expect(issue?.message).toBe(message);
    }
  });
});

describe("adding an item: several wrong fields at once (AC-12)", () => {
  it("reports every wrong field in one go, including the date rule", () => {
    const result = foodItemInputSchema.safeParse({
      ...validInput,
      name: "",
      category: undefined,
      quantity: -1,
      priceInr: -5,
      expiryDate: addDays(today, -1),
    });
    const fields = result.error!.issues.map((issue) => issue.path[0]);
    expect([...new Set(fields)].sort()).toEqual(["category", "expiryDate", "name", "priceInr", "quantity"]);
  });

  it("does not run the date rule on a date that is not a date", () => {
    const result = foodItemInputSchema.safeParse({ ...validInput, expiryDate: "soon" });
    expect(result.error!.issues.map((issue) => issue.message)).toEqual(["Enter a valid date"]);
  });
});

describe("listing the inventory (AC-13)", () => {
  async function kitchen() {
    const user = await createTestUser("Asha");
    await createTestItem(user.id, { name: "Basmati rice", category: "GRAINS", expiresIn: 90 });
    await createTestItem(user.id, { name: "Milk", category: "DAIRY", expiresIn: 1 });
    await createTestItem(user.id, { name: "Paneer", category: "DAIRY", expiresIn: 5 });
    await createTestItem(user.id, { name: "Old bread", category: "GRAINS", expiresIn: -2, boughtAgo: 6 });
    return user;
  }
  const names = (items: { name: string }[]) => items.map((item) => item.name);

  it("lists active items soonest expiry first, each with its freshness", async () => {
    const user = await kitchen();
    const items = await listItems(user.id);
    expect(items.map((item) => [item.name, item.freshness])).toEqual([
      ["Old bread", "EXPIRED"],
      ["Milk", "URGENT"],
      ["Paneer", "USE_SOON"],
      ["Basmati rice", "FRESH"],
    ]);
  });

  it("sorts by expiry both ways", async () => {
    const user = await kitchen();
    expect(names(await listItems(user.id, { sort: "expiry-asc" }))).toEqual([
      "Old bread",
      "Milk",
      "Paneer",
      "Basmati rice",
    ]);
    expect(names(await listItems(user.id, { sort: "expiry-desc" }))).toEqual([
      "Basmati rice",
      "Paneer",
      "Milk",
      "Old bread",
    ]);
  });

  it("searches by part of the name in any letter case", async () => {
    const user = await kitchen();
    expect(names(await listItems(user.id, { search: "RICE" }))).toEqual(["Basmati rice"]);
    expect(names(await listItems(user.id, { search: "il" }))).toEqual(["Milk"]);
    expect(await listItems(user.id, { search: "mango" })).toEqual([]);
  });

  it("filters by category", async () => {
    const user = await kitchen();
    expect(names(await listItems(user.id, { category: "DAIRY" }))).toEqual(["Milk", "Paneer"]);
    expect(await listItems(user.id, { category: "MEAT" })).toEqual([]);
  });

  it.each([
    ["FRESH", ["Basmati rice"]],
    ["USE_SOON", ["Paneer"]],
    ["URGENT", ["Milk"]],
    ["EXPIRED", ["Old bread"]],
  ] as const)("filters by freshness %s", async (freshness, expected) => {
    const user = await kitchen();
    expect(names(await listItems(user.id, { freshness }))).toEqual(expected);
  });

  it("combines search, category and freshness", async () => {
    const user = await kitchen();
    expect(names(await listItems(user.id, { category: "GRAINS", freshness: "EXPIRED", search: "bread" }))).toEqual([
      "Old bread",
    ]);
    expect(await listItems(user.id, { category: "GRAINS", freshness: "URGENT" })).toEqual([]);
  });

  it("uses the given 'today' to work out freshness", async () => {
    const user = await kitchen();
    const inTenDays = addDays(today, 10);
    const milk = (await listItems(user.id, { search: "Milk" }, inTenDays))[0];
    expect(milk).toMatchObject({ daysLeft: -9, freshness: "EXPIRED" });
  });

  it("keeps finished items out of the main list and shows them in the Finished view", async () => {
    const user = await kitchen();
    const juice = await createTestItem(user.id, { name: "Orange juice" });
    await db.foodItem.update({
      where: { id: juice.id },
      data: { status: "FINISHED", quantity: 0, finishedAt: new Date() },
    });
    expect(names(await listItems(user.id))).not.toContain("Orange juice");
    expect(names(await listItems(user.id, { status: "FINISHED" }))).toEqual(["Orange juice"]);
  });

  it("never returns another user's items", async () => {
    const asha = await kitchen();
    const ravi = await createTestUser("Ravi");
    await createTestItem(ravi.id, { name: "Ravi's milk", expiresIn: 1 });
    expect(names(await listItems(asha.id, { search: "milk" }))).toEqual(["Milk"]);
    expect(names(await listItems(ravi.id))).toEqual(["Ravi's milk"]);
  });

  it("reads filters from a query string, with defaults, and rejects unknown values", () => {
    expect(itemListQuerySchema.parse({})).toEqual({ status: "ACTIVE", sort: "expiry-asc" });
    expect(itemListQuerySchema.parse({ search: " milk ", category: "DAIRY", freshness: "URGENT" })).toMatchObject({
      search: "milk",
      category: "DAIRY",
      freshness: "URGENT",
    });
    expect(itemListQuerySchema.safeParse({ category: "CANDY" }).success).toBe(false);
    expect(itemListQuerySchema.safeParse({ freshness: "ROTTEN" }).success).toBe(false);
    expect(itemListQuerySchema.safeParse({ sort: "name" }).success).toBe(false);
  });

  it("the page ignores filter values it does not understand instead of failing", () => {
    expect(itemListPageQuerySchema.parse({ category: "CANDY", freshness: "ROTTEN", sort: "name", status: "x" })).toEqual({
      status: "ACTIVE",
      sort: "expiry-asc",
    });
    expect(itemListPageQuerySchema.parse({ category: ["DAIRY", "MEAT"], search: "milk" })).toEqual({
      search: "milk",
      status: "ACTIVE",
      sort: "expiry-asc",
    });
    expect(itemListPageQuerySchema.parse({ category: "DAIRY", status: "FINISHED", sort: "expiry-desc" })).toEqual({
      category: "DAIRY",
      status: "FINISHED",
      sort: "expiry-desc",
    });
  });

  it("writes filters back into the address, leaving defaults out", () => {
    expect(inventoryHref({})).toBe("/inventory");
    expect(inventoryHref({ status: "ACTIVE", sort: "expiry-asc" })).toBe("/inventory");
    expect(inventoryHref({ search: "red rice", category: "GRAINS", freshness: "USE_SOON", sort: "expiry-desc" })).toBe(
      "/inventory?search=red+rice&category=GRAINS&freshness=USE_SOON&sort=expiry-desc",
    );
    expect(inventoryHref({ status: "FINISHED" })).toBe("/inventory?status=FINISHED");
    expect(hasActiveFilters({ sort: "expiry-desc", status: "FINISHED" })).toBe(false);
    expect(hasActiveFilters({ freshness: "URGENT" })).toBe(true);
  });

  it("counts the items at each freshness level", async () => {
    const user = await kitchen();
    await createTestItem(user.id, { name: "Curd", expiresIn: 0 });
    expect(countByFreshness(await listItems(user.id))).toEqual({ FRESH: 1, USE_SOON: 1, URGENT: 2, EXPIRED: 1 });
    expect(countByFreshness([])).toEqual({ FRESH: 0, USE_SOON: 0, URGENT: 0, EXPIRED: 0 });
  });
});

describe("item detail and history (AC-14)", () => {
  it("returns every field and the eaten and wasted history, newest first", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { name: "Curd", quantity: 4, priceInr: 80, boughtAgo: 5 });
    const eatenEarlier = await createTestConsumption(user.id, row, { quantity: 1, daysAgo: 3 });
    const wasted = await createTestWaste(user.id, row, { quantity: 0.5, daysAgo: 1, reason: "SPOILED" });
    const eatenToday = await createTestConsumption(user.id, row, { quantity: 1, daysAgo: 0 });

    const detail = await getItemDetail(user.id, row.id);
    expect(detail.item).toMatchObject({
      id: row.id,
      name: "Curd",
      category: "DAIRY",
      quantity: 4,
      unit: "L",
      storageLocation: "REFRIGERATOR",
      priceInr: 80,
      daysLeft: 5,
      freshness: "USE_SOON",
    });
    expect(detail.history.map((entry) => entry.id)).toEqual([eatenToday.id, wasted.id, eatenEarlier.id]);
    expect(detail.history[1]).toMatchObject({
      kind: "WASTED",
      quantity: 0.5,
      date: addDays(today, -1),
      reason: "SPOILED",
      estimatedValueInr: 10,
      beforeExpiry: null,
    });
    expect(detail.history[2]).toMatchObject({
      kind: "CONSUMED",
      quantity: 1,
      date: addDays(today, -3),
      estimatedValueInr: 20,
      beforeExpiry: true,
      reason: null,
    });
    expect(detail.canEditQuantity).toBe(false);
  });

  it("says the quantity can be edited while there is no history", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id);
    const detail = await getItemDetail(user.id, row.id);
    expect(detail.history).toEqual([]);
    expect(detail.canEditQuantity).toBe(true);
    expect(detail.finishedAt).toBeNull();
  });

  it("gives pages null, not an error, for an item the user does not have", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const row = await createTestItem(asha.id);
    expect(await findItemDetail(ravi.id, row.id)).toBeNull();
    expect(await findItemDetail(asha.id, "no-such-id")).toBeNull();
    expect((await findItemDetail(asha.id, row.id))?.item.id).toBe(row.id);
  });

  it("still shows a finished item and its history", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { name: "Juice", quantity: 1 });
    await createTestConsumption(user.id, row, { quantity: 1 });
    await db.foodItem.update({
      where: { id: row.id },
      data: { status: "FINISHED", quantity: 0, finishedAt: new Date() },
    });
    const detail = await getItemDetail(user.id, row.id);
    expect(detail.item.status).toBe("FINISHED");
    expect(detail.history).toHaveLength(1);
    expect(detail.finishedAt).not.toBeNull();
  });
});

describe("editing an item (AC-14)", () => {
  it("saves every edited field", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { name: "Milk", quantity: 1 });
    const item = await updateItem(
      user.id,
      row.id,
      foodItemUpdateSchema.parse({
        name: "Toned milk",
        category: "BEVERAGES",
        quantity: 2,
        unit: "pack",
        purchaseDate: addDays(today, -2),
        expiryDate: addDays(today, 10),
        storageLocation: "FREEZER",
        priceInr: 120,
        notes: "for chai",
      }),
    );
    expect(item).toMatchObject({
      id: row.id,
      name: "Toned milk",
      category: "BEVERAGES",
      quantity: 2,
      initialQuantity: 2,
      unit: "pack",
      purchaseDate: addDays(today, -2),
      expiryDate: addDays(today, 10),
      storageLocation: "FREEZER",
      priceInr: 120,
      notes: "for chai",
      freshness: "FRESH",
    });
    const stored = await getItemDetail(user.id, row.id);
    expect(stored.item).toEqual(item);
  });

  it("keeps the quantity when it is left out", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { quantity: 3 });
    const withoutQuantity = { ...validInput, quantity: undefined };
    const item = await updateItem(user.id, row.id, foodItemUpdateSchema.parse(withoutQuantity));
    expect(item).toMatchObject({ quantity: 3, initialQuantity: 3 });
  });

  it("locks the quantity once the item has a record, but still saves other fields", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { quantity: 3 });
    await createTestConsumption(user.id, row, { quantity: 1 });

    const error = await rejection(
      updateItem(user.id, row.id, foodItemUpdateSchema.parse({ ...validInput, quantity: 5 })),
    );
    expect(error.status).toBe(400);
    expect(error.fields?.quantity).toMatch(/locked/);

    const item = await updateItem(
      user.id,
      row.id,
      foodItemUpdateSchema.parse({ ...validInput, name: "Renamed", quantity: 3, purchaseDate: addDays(today, -1) }),
    );
    expect(item).toMatchObject({ name: "Renamed", quantity: 3, initialQuantity: 3 });
  });

  it("refuses a purchase date after a day that already has a record", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { quantity: 3, boughtAgo: 5 });
    await createTestWaste(user.id, row, { quantity: 1, daysAgo: 2 });
    const error = await rejection(
      updateItem(user.id, row.id, foodItemUpdateSchema.parse({ ...validInput, quantity: 3, purchaseDate: today })),
    );
    expect(error.fields?.purchaseDate).toBeDefined();
  });

  it("clears the item's reminders when the expiry date changes, and only then", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { quantity: 1, expiresIn: 1, boughtAgo: 0 });
    const other = await createTestItem(user.id, { name: "Curd", expiresIn: 1 });
    const reminder = (foodItemId: string) =>
      db.notification.create({
        data: { userId: user.id, foodItemId, type: "D1", title: "Expires tomorrow", message: "Use it soon" },
      });
    await reminder(row.id);
    await reminder(other.id);

    await updateItem(user.id, row.id, foodItemUpdateSchema.parse({ ...validInput, name: "Same date" }));
    expect(await db.notification.count({ where: { foodItemId: row.id } })).toBe(1);

    await updateItem(user.id, row.id, foodItemUpdateSchema.parse({ ...validInput, expiryDate: addDays(today, 9) }));
    expect(await db.notification.count({ where: { foodItemId: row.id } })).toBe(0);
    expect(await db.notification.count({ where: { foodItemId: other.id } })).toBe(1);
  });
});

describe("deleting an item (AC-14)", () => {
  it("removes it from every list but keeps the row and its records", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { name: "Spinach", quantity: 2 });
    await createTestConsumption(user.id, row, { quantity: 1 });
    await createTestWaste(user.id, row, { quantity: 0.5 });

    await deleteItem(user.id, row.id);

    expect(await listItems(user.id)).toEqual([]);
    expect(await listItems(user.id, { status: "FINISHED" })).toEqual([]);
    expect((await rejection(getItemDetail(user.id, row.id))).status).toBe(404);

    const stored = await db.foodItem.findUniqueOrThrow({ where: { id: row.id } });
    expect(stored.deletedAt).not.toBeNull();
    expect(await db.consumptionRecord.count({ where: { foodItemId: row.id } })).toBe(1);
    expect(await db.wasteRecord.count({ where: { foodItemId: row.id } })).toBe(1);
  });

  it("removes unread reminders for the item and keeps read ones", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id, { expiresIn: 0 });
    await db.notification.create({
      data: { userId: user.id, foodItemId: row.id, type: "D1", title: "t", message: "m", readAt: new Date() },
    });
    await db.notification.create({
      data: { userId: user.id, foodItemId: row.id, type: "D0", title: "t", message: "m" },
    });
    await deleteItem(user.id, row.id);
    const left = await db.notification.findMany({ where: { foodItemId: row.id } });
    expect(left.map((notification) => notification.type)).toEqual(["D1"]);
  });

  it("answers 'not found' when the item is already deleted", async () => {
    const user = await createTestUser();
    const row = await createTestItem(user.id);
    await deleteItem(user.id, row.id);
    expect((await rejection(deleteItem(user.id, row.id))).status).toBe(404);
    expect((await rejection(updateItem(user.id, row.id, foodItemUpdateSchema.parse(validInput)))).status).toBe(404);
  });
});

describe("another user's item is 'not found' (AC-20)", () => {
  it("for detail, edit and delete, and nothing is changed", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const row = await createTestItem(asha.id, { name: "Asha's milk", expiresIn: 1, boughtAgo: 0 });

    // Each attempt is started only when its turn comes, one after another.
    const attempts = [
      () => getItemDetail(ravi.id, row.id),
      () => updateItem(ravi.id, row.id, foodItemUpdateSchema.parse({ ...validInput, name: "Taken" })),
      () => deleteItem(ravi.id, row.id),
    ];
    for (const attempt of attempts) {
      const error = await rejection(attempt());
      expect(error.status).toBe(404);
      expect(error.code).toBe("NOT_FOUND");
    }

    const stored = await db.foodItem.findUniqueOrThrow({ where: { id: row.id } });
    expect(stored).toMatchObject({ name: "Asha's milk", deletedAt: null, userId: asha.id });
    expect(stored.expiryDate).toEqual(isoToDate(addDays(today, 1)));
  });

  it("an id that does not exist is the same 'not found'", async () => {
    const user = await createTestUser();
    const error = await rejection(getItemDetail(user.id, "no-such-id"));
    expect(error.status).toBe(404);
    expect(error.message).toBe("Food item not found.");
  });
});
