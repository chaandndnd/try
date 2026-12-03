import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestItem, createTestUser } from "@tests/helpers/factories";
import { addDays, todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import * as events from "@/server/insights/events";
import { getItemDetail, listItems } from "@/server/pantry/queries";
import {
  consumptionInputSchema,
  recordConsumption,
  recordWaste,
  wasteInputSchema,
} from "@/server/pantry/records";

// Tests for eating and wasting: the stock arithmetic, the FINISHED rule,
// the record fields, what insights is told, and the ownership rule.

const today = todayIso();

afterEach(() => {
  vi.restoreAllMocks();
});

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

const stockOf = async (id: string) => (await db.foodItem.findUniqueOrThrow({ where: { id } })).quantity;
const eat = (foodItemId: string, quantity: number, date = today) => ({ foodItemId, quantity, date });
const waste = (foodItemId: string, quantity: number, date = today) => ({
  foodItemId,
  quantity,
  date,
  reason: "SPOILED" as const,
});

describe("recording food eaten (AC-16)", () => {
  it("takes the quantity off the stock and writes the record", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { name: "Milk", quantity: 2, priceInr: 120, expiresIn: 5 });

    const result = await recordConsumption(user.id, eat(item.id, 0.5));

    expect(result.item).toMatchObject({ id: item.id, quantity: 1.5, initialQuantity: 2, status: "ACTIVE" });
    const record = await db.consumptionRecord.findUniqueOrThrow({ where: { id: result.recordId } });
    expect(record).toMatchObject({
      userId: user.id,
      foodItemId: item.id,
      quantity: 0.5,
      daysLeft: 5,
      beforeExpiry: true,
      rescued: false,
      estimatedValueInr: 30, // 0.5 of 2, bought for 120
    });
    expect(await stockOf(item.id)).toBe(1.5);
  });

  it("keeps the stock free of rounding noise", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 1 });
    for (let count = 0; count < 3; count++) await recordConsumption(user.id, eat(item.id, 0.1));
    expect(await stockOf(item.id)).toBe(0.7);
  });

  it.each([
    ["with 5 days left: before expiry, not a rescue", 5, { daysLeft: 5, beforeExpiry: true, rescued: false }],
    ["with 2 days left: a rescue", 2, { daysLeft: 2, beforeExpiry: true, rescued: true }],
    ["on the expiry date: a rescue", 0, { daysLeft: 0, beforeExpiry: true, rescued: true }],
    ["a day after the expiry date: neither", -1, { daysLeft: -1, beforeExpiry: false, rescued: false }],
  ])("marks food eaten %s", async (_label, expiresIn, expected) => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { expiresIn, boughtAgo: 3 });
    const { recordId } = await recordConsumption(user.id, eat(item.id, 1));
    expect(await db.consumptionRecord.findUniqueOrThrow({ where: { id: recordId } })).toMatchObject(expected);
  });

  it("uses the date the user gives, not today, to work out days left", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { expiresIn: 1, boughtAgo: 5, quantity: 2 });
    const { recordId } = await recordConsumption(user.id, eat(item.id, 1, addDays(today, -3)));
    const record = await db.consumptionRecord.findUniqueOrThrow({ where: { id: recordId } });
    expect(record).toMatchObject({ daysLeft: 4, rescued: false });
  });

  it("rejects more than is left, and changes nothing", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 1.5, unit: "L" });
    const error = await rejection(recordConsumption(user.id, eat(item.id, 2)));
    expect(error.status).toBe(400);
    expect(error.fields?.quantity).toBe("Only 1.5 L left");
    expect(await stockOf(item.id)).toBe(1.5);
    expect(await db.consumptionRecord.count({ where: { foodItemId: item.id } })).toBe(0);
  });

  it.each([
    ["zero", 0],
    ["a negative number", -1],
    ["an amount that rounds to zero", 0.001],
  ])("rejects a quantity of %s", (_label, quantity) => {
    const result = consumptionInputSchema.safeParse(eat("some-id", quantity));
    expect(result.success).toBe(false);
    expect(result.error!.issues[0].path).toEqual(["quantity"]);
  });

  it("rejects a date in the future or before the purchase date", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { boughtAgo: 2 });
    const future = await rejection(recordConsumption(user.id, eat(item.id, 1, addDays(today, 1))));
    expect(future.fields?.date).toBe("The date cannot be in the future");
    const tooEarly = await rejection(recordConsumption(user.id, eat(item.id, 1, addDays(today, -3))));
    expect(tooEarly.fields?.date).toMatch(/before you bought it/);
    expect(await stockOf(item.id)).toBe(1);
    // "Today" can be fixed: with a later today, tomorrow's date is fine.
    await recordConsumption(user.id, eat(item.id, 1, addDays(today, 1)), addDays(today, 1));
    expect(await stockOf(item.id)).toBe(0);
  });

  it("marks the item FINISHED at zero and keeps its history viewable", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { name: "Juice", quantity: 1 });
    await recordConsumption(user.id, eat(item.id, 0.4));
    const result = await recordConsumption(user.id, eat(item.id, 0.6));

    expect(result.item).toMatchObject({ quantity: 0, status: "FINISHED" });
    const stored = await db.foodItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(stored).toMatchObject({ quantity: 0, status: "FINISHED", deletedAt: null });
    expect(stored.finishedAt).not.toBeNull();

    expect(await listItems(user.id)).toEqual([]);
    expect((await listItems(user.id, { status: "FINISHED" })).map((entry) => entry.name)).toEqual(["Juice"]);
    const detail = await getItemDetail(user.id, item.id);
    expect(detail.history.map((entry) => entry.quantity).sort()).toEqual([0.4, 0.6]);
    expect(detail.finishedAt).not.toBeNull();
  });

  it("refuses to take more from a finished item", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 1 });
    await recordConsumption(user.id, eat(item.id, 1));
    const error = await rejection(recordConsumption(user.id, eat(item.id, 0.5)));
    expect(error.fields?.quantity).toBe("This item is already finished");
    expect(await stockOf(item.id)).toBe(0);
  });

  it("removes the item's unread reminders when it is finished, and keeps read ones", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 1, expiresIn: 0 });
    const reminder = { userId: user.id, foodItemId: item.id, title: "t", message: "m" };
    await db.notification.create({ data: { ...reminder, type: "D1", readAt: new Date() } });
    await db.notification.create({ data: { ...reminder, type: "D0" } });

    await recordConsumption(user.id, eat(item.id, 0.5));
    expect(await db.notification.count({ where: { foodItemId: item.id } })).toBe(2); // not finished yet

    await recordConsumption(user.id, eat(item.id, 0.5));
    const left = await db.notification.findMany({ where: { foodItemId: item.id } });
    expect(left.map((notification) => notification.type)).toEqual(["D1"]);
  });
});

describe("two requests at the same moment (AC-16)", () => {
  it("cannot take the stock below zero: only one of two succeeds", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 1 });

    const results = await Promise.allSettled([
      recordConsumption(user.id, eat(item.id, 0.6)),
      recordConsumption(user.id, eat(item.id, 0.6)),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const failed = results.find((result) => result.status === "rejected") as PromiseRejectedResult;
    expect(failed.reason).toBeInstanceOf(AppError);
    expect((failed.reason as AppError).status).toBe(400);
    expect(await stockOf(item.id)).toBe(0.4);
    expect(await db.consumptionRecord.count({ where: { foodItemId: item.id } })).toBe(1);
  });

  it("six requests for 1 each against a stock of 3: exactly three succeed", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 3 });

    const requests = [0, 1, 2].flatMap(() => [
      recordConsumption(user.id, eat(item.id, 1)),
      recordWaste(user.id, waste(item.id, 1)),
    ]);
    const results = await Promise.allSettled(requests);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    const stored = await db.foodItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(stored).toMatchObject({ quantity: 0, status: "FINISHED" });
    const records =
      (await db.consumptionRecord.count({ where: { foodItemId: item.id } })) +
      (await db.wasteRecord.count({ where: { foodItemId: item.id } }));
    expect(records).toBe(3);
  });
});

describe("recording food wasted (AC-17)", () => {
  it("follows the same stock rules and stores the reason, note and value", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { name: "Spinach", quantity: 2, priceInr: 40 });

    const input = wasteInputSchema.parse({
      foodItemId: item.id,
      quantity: 0.5,
      date: today,
      reason: "SPOILED",
      note: "  went slimy  ",
    });
    const result = await recordWaste(user.id, input);

    expect(result.item).toMatchObject({ quantity: 1.5, status: "ACTIVE" });
    const record = await db.wasteRecord.findUniqueOrThrow({ where: { id: result.recordId } });
    expect(record).toMatchObject({
      userId: user.id,
      foodItemId: item.id,
      quantity: 0.5,
      reason: "SPOILED",
      note: "went slimy",
      estimatedValueInr: 10,
    });

    const tooMuch = await rejection(recordWaste(user.id, waste(item.id, 5)));
    expect(tooMuch.fields?.quantity).toBe("Only 1.5 L left");

    const last = await recordWaste(user.id, waste(item.id, 1.5));
    expect(last.item).toMatchObject({ quantity: 0, status: "FINISHED" });
    expect((await getItemDetail(user.id, item.id)).history).toHaveLength(2);
  });

  it("accepts only the four reasons", () => {
    for (const reason of ["EXPIRED", "SPOILED", "EXCESS_PURCHASE", "OTHER"]) {
      expect(wasteInputSchema.safeParse({ ...waste("id", 1), reason }).success).toBe(true);
    }
    for (const reason of ["FORGOT", "", undefined]) {
      const result = wasteInputSchema.safeParse({ ...waste("id", 1), reason });
      expect(result.success).toBe(false);
      expect(result.error!.issues[0]).toMatchObject({ path: ["reason"], message: "Choose a reason" });
    }
  });

  it("awards no points, and insights is still told about the waste", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 2 });
    const recordActivity = vi.spyOn(events, "recordActivity");

    const result = await recordWaste(user.id, waste(item.id, 1));

    expect(result.activity).toEqual({ pointsAwarded: 0, unlocked: [] });
    expect(await db.ecoPointsTransaction.count({ where: { userId: user.id } })).toBe(0);
    expect(recordActivity).toHaveBeenCalledTimes(1);
    expect(recordActivity.mock.calls[0][1]).toEqual({
      type: "WASTED",
      userId: user.id,
      wasteRecordId: result.recordId,
    });
  });
});

describe("what insights is told about food eaten", () => {
  it("sends CONSUMED with the new record's id and returns what was awarded", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 2, expiresIn: 1 });
    const recordActivity = vi.spyOn(events, "recordActivity");

    const result = await recordConsumption(user.id, eat(item.id, 1));

    expect(recordActivity).toHaveBeenCalledTimes(1);
    expect(recordActivity.mock.calls[0][1]).toEqual({
      type: "CONSUMED",
      userId: user.id,
      consumptionRecordId: result.recordId,
    });
    // Eaten with 1 day left: insights pays 10 for "before expiry" + 5 for the rescue.
    expect(result.activity.pointsAwarded).toBe(15);
  });

  it("undoes the stock change if anything later in the transaction fails", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { quantity: 2 });
    vi.spyOn(events, "recordActivity").mockRejectedValueOnce(new Error("insights is broken"));

    await expect(recordConsumption(user.id, eat(item.id, 2))).rejects.toThrow("insights is broken");

    const stored = await db.foodItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(stored).toMatchObject({ quantity: 2, status: "ACTIVE", finishedAt: null });
    expect(await db.consumptionRecord.count({ where: { foodItemId: item.id } })).toBe(0);
  });
});

describe("another user's item is 'not found' (AC-20)", () => {
  it("for eating and for wasting, and nothing is changed", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const item = await createTestItem(asha.id, { quantity: 2 });

    const eating = await rejection(recordConsumption(ravi.id, eat(item.id, 1)));
    const wasting = await rejection(recordWaste(ravi.id, waste(item.id, 1)));
    for (const error of [eating, wasting]) {
      expect(error.status).toBe(404);
      expect(error.code).toBe("NOT_FOUND");
    }

    expect(await stockOf(item.id)).toBe(2);
    expect(await db.consumptionRecord.count({ where: { foodItemId: item.id } })).toBe(0);
    expect(await db.wasteRecord.count({ where: { foodItemId: item.id } })).toBe(0);
  });

  it("a deleted item and an unknown id are 'not found' too", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id);
    await db.foodItem.update({ where: { id: item.id }, data: { deletedAt: new Date() } });
    expect((await rejection(recordConsumption(user.id, eat(item.id, 1)))).status).toBe(404);
    expect((await rejection(recordWaste(user.id, waste("no-such-id", 1)))).status).toBe(404);
  });

  it("a user never sees another user's records in an item's history", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const ashasItem = await createTestItem(asha.id, { quantity: 2 });
    const ravisItem = await createTestItem(ravi.id, { quantity: 2 });
    await recordConsumption(asha.id, eat(ashasItem.id, 1));
    await recordWaste(ravi.id, waste(ravisItem.id, 1));

    expect((await getItemDetail(asha.id, ashasItem.id)).history.map((entry) => entry.kind)).toEqual(["CONSUMED"]);
    expect((await getItemDetail(ravi.id, ravisItem.id)).history.map((entry) => entry.kind)).toEqual(["WASTED"]);
    expect((await rejection(getItemDetail(ravi.id, ashasItem.id))).status).toBe(404);
  });
});
