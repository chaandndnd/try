// AC-25 to AC-28 on the shopping services, against the real test database:
// add / edit / purchase / un-mark / delete, the in-stock and on-list warnings,
// and that a second user can never see or change the first user's items.
// recordActivity is replaced by a spy so the test checks that it is called
// (and only when marking purchased), whatever insights does with the event.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestItem, createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";

const recordActivity = vi.hoisted(() =>
  vi.fn(async () => ({ pointsAwarded: 5, unlocked: [] as { code: string; title: string }[] })),
);
vi.mock("@/server/insights/events", () => ({ recordActivity }));

import {
  addShoppingItem,
  deleteShoppingItem,
  listShopping,
  shoppingInputSchema,
  shoppingUpdateSchema,
  updateShoppingItem,
} from "./shopping";

const input = (name: string, extra: Record<string, unknown> = {}) => shoppingInputSchema.parse({ name, ...extra });

beforeEach(() => {
  recordActivity.mockClear();
});

describe("add, edit, purchase, un-mark, delete (AC-25)", () => {
  it("adds an item with defaults and lists it as pending", async () => {
    const user = await createTestUser();
    const item = await addShoppingItem(user.id, input("Rice"));
    expect(item).toMatchObject({ name: "Rice", quantity: 1, unit: "pcs", status: "PENDING", source: "MANUAL", inStockWhenAdded: false });
    const list = await listShopping(user.id);
    expect(list.pending.map((i) => i.name)).toEqual(["Rice"]);
    expect(list.purchased).toEqual([]);
  });

  it("edits the quantity", async () => {
    const user = await createTestUser();
    const item = await addShoppingItem(user.id, input("Rice"));
    const { item: updated } = await updateShoppingItem(user.id, item.id, shoppingUpdateSchema.parse({ quantity: 2.5, unit: "kg" }));
    expect(updated).toMatchObject({ quantity: 2.5, unit: "kg" });
  });

  it("marks purchased (with an activity event in the same call) and un-marks without one", async () => {
    const user = await createTestUser();
    const item = await addShoppingItem(user.id, input("Rice"));

    const bought = await updateShoppingItem(user.id, item.id, { status: "PURCHASED" });
    expect(bought.item.status).toBe("PURCHASED");
    expect(bought.item.purchasedAt).not.toBeNull();
    expect(bought.activity.pointsAwarded).toBe(5);
    expect(recordActivity).toHaveBeenCalledTimes(1);
    expect(recordActivity).toHaveBeenCalledWith(expect.anything(), {
      type: "SHOPPING_PURCHASED",
      userId: user.id,
      shoppingItemId: item.id,
    });
    const list = await listShopping(user.id);
    expect(list.pending).toEqual([]);
    expect(list.purchased.map((i) => i.name)).toEqual(["Rice"]);

    const again = await updateShoppingItem(user.id, item.id, { status: "PURCHASED" }); // already bought
    expect(again.activity.pointsAwarded).toBe(0);
    expect(recordActivity).toHaveBeenCalledTimes(1);

    const undone = await updateShoppingItem(user.id, item.id, { status: "PENDING" });
    expect(undone.item).toMatchObject({ status: "PENDING", purchasedAt: null });
    expect(undone.activity).toEqual({ pointsAwarded: 0, unlocked: [] });
    expect(recordActivity).toHaveBeenCalledTimes(1);
  });

  it("deletes an item", async () => {
    const user = await createTestUser();
    const item = await addShoppingItem(user.id, input("Rice"));
    await deleteShoppingItem(user.id, item.id);
    expect(await db.shoppingItem.count({ where: { userId: user.id } })).toBe(0);
  });

  it("rejects bad input per field", () => {
    expect(shoppingInputSchema.safeParse({ name: " " }).success).toBe(false);
    expect(shoppingInputSchema.safeParse({ name: "Rice", quantity: 0 }).success).toBe(false);
    expect(shoppingInputSchema.safeParse({ name: "Rice", unit: "bucket" }).success).toBe(false);
    expect(shoppingUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("rejects a quantity below 0.01, which would be stored as 0 (S-7)", () => {
    const add = shoppingInputSchema.safeParse({ name: "Rice", quantity: 0.001 });
    const edit = shoppingUpdateSchema.safeParse({ quantity: 0.001 });
    for (const result of [add, edit]) {
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].message).toBe("Quantity must be at least 0.01");
    }
    expect(shoppingInputSchema.safeParse({ name: "Rice", quantity: 0.01 }).success).toBe(true);
    expect(shoppingUpdateSchema.safeParse({ quantity: 0.01 }).success).toBe(true);
  });
});

describe("duplicate warnings (AC-26)", () => {
  it("refuses an item that is in stock, with the stock details, then adds it when confirmed", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Amul Milk", quantity: 1.5, unit: "L", expiresIn: 1 });

    await expect(addShoppingItem(user.id, input("Milk"))).rejects.toMatchObject({
      status: 409,
      code: "ALREADY_IN_STOCK",
      message: expect.stringContaining("Amul Milk (1.5 L, expires tomorrow)"),
      fields: { items: JSON.stringify([{ name: "Amul Milk", quantity: 1.5, unit: "L", daysLeft: 1 }]) },
    });
    expect((await listShopping(user.id)).pending).toEqual([]);

    const item = await addShoppingItem(user.id, input("Milk", { confirm: true }));
    expect(item.inStockWhenAdded).toBe(true);
  });

  it("does not warn about expired, finished or deleted stock", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Milk", expiresIn: -2 });
    const finished = await createTestItem(user.id, { name: "Eggs" });
    await db.foodItem.update({ where: { id: finished.id }, data: { status: "FINISHED", quantity: 0 } });
    const deleted = await createTestItem(user.id, { name: "Bread" });
    await db.foodItem.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    for (const name of ["Milk", "Eggs", "Bread"]) {
      expect((await addShoppingItem(user.id, input(name))).inStockWhenAdded).toBe(false);
    }
  });

  it("does not confuse different products that share one word", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Amul Milk" });
    expect((await addShoppingItem(user.id, input("Amul Butter"))).inStockWhenAdded).toBe(false);
  });

  it("never adds a name twice to the pending list", async () => {
    const user = await createTestUser();
    await addShoppingItem(user.id, input("Rice"));
    await expect(addShoppingItem(user.id, input("rice "))).rejects.toMatchObject({ status: 409, code: "ALREADY_ON_LIST" });
    // once bought it may be added again
    const [only] = (await listShopping(user.id)).pending;
    await updateShoppingItem(user.id, only.id, { status: "PURCHASED" });
    await expect(addShoppingItem(user.id, input("Rice"))).resolves.toMatchObject({ status: "PENDING" });
  });
});

describe("another user's items (AC-28)", () => {
  it("are invisible and untouchable for user B", async () => {
    const a = await createTestUser();
    const b = await createTestUser();
    const item = await addShoppingItem(a.id, input("Rice"));

    expect(await listShopping(b.id)).toEqual({ pending: [], purchased: [] });
    await expect(updateShoppingItem(b.id, item.id, { quantity: 9 })).rejects.toMatchObject({ status: 404 });
    await expect(updateShoppingItem(b.id, item.id, { status: "PURCHASED" })).rejects.toMatchObject({ status: 404 });
    await expect(deleteShoppingItem(b.id, item.id)).rejects.toMatchObject({ status: 404 });

    const untouched = await db.shoppingItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(untouched).toMatchObject({ quantity: 1, status: "PENDING", userId: a.id });
    expect(recordActivity).not.toHaveBeenCalled();
  });

  it("is a 404 for an id that does not exist", async () => {
    const user = await createTestUser();
    await expect(deleteShoppingItem(user.id, "nope")).rejects.toMatchObject({ status: 404 });
  });

  it("only warns about the user's own stock", async () => {
    const a = await createTestUser();
    const b = await createTestUser();
    await createTestItem(a.id, { name: "Milk" });
    expect((await addShoppingItem(b.id, input("Milk"))).inStockWhenAdded).toBe(false);
  });
});
