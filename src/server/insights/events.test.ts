import { describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { recordActivity } from "./events";
import { getPointsSummary, getPointsTotal } from "./points";
import { eat, makeItem, pointsRows, waste } from "./test-support";

// AC-31: what each event pays, and that the same trigger never pays twice.
// The achievement catalogue is NOT loaded in this file, so the numbers here
// are the event's own points only (achievement bonuses: achievements.test.ts).

/** Run one event the way pantry does: inside a transaction. */
function record(event: Parameters<typeof recordActivity>[1]) {
  return db.$transaction((tx) => recordActivity(tx, event));
}

describe("points for adding an item", () => {
  it("pays +5 and stores one transaction", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id, { name: "Paneer" });

    const result = await record({ type: "ITEM_ADDED", userId: user.id, foodItemId: item.id });

    expect(result).toEqual({ pointsAwarded: 5, unlocked: [] });
    const rows = await pointsRows(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      points: 5,
      reason: "ITEM_ADDED",
      dedupeKey: `ITEM_ADDED:${item.id}`,
      foodItemId: item.id,
      description: "Added Paneer to your kitchen",
    });
  });

  it("pays nothing the second time the same event arrives", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id);
    const event = { type: "ITEM_ADDED", userId: user.id, foodItemId: item.id } as const;

    expect((await record(event)).pointsAwarded).toBe(5);
    expect((await record(event)).pointsAwarded).toBe(0);
    expect(await pointsRows(user.id)).toHaveLength(1);
    expect(await getPointsTotal(user.id)).toBe(5);
  });

  it("absorbs a repeat inside one transaction without aborting it", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id);
    const event = { type: "ITEM_ADDED", userId: user.id, foodItemId: item.id } as const;

    const results = await db.$transaction(async (tx) => {
      const first = await recordActivity(tx, event);
      const second = await recordActivity(tx, event);
      // The transaction is still usable after the repeat.
      await tx.foodItem.update({ where: { id: item.id }, data: { notes: "still writable" } });
      return [first.pointsAwarded, second.pointsAwarded];
    });

    expect(results).toEqual([5, 0]);
    expect(await pointsRows(user.id)).toHaveLength(1);
    expect((await db.foodItem.findUniqueOrThrow({ where: { id: item.id } })).notes).toBe("still writable");
  });

  it("pays nothing for an item that belongs to someone else", async () => {
    const owner = await createTestUser("Owner");
    const other = await createTestUser("Other");
    const item = await makeItem(owner.id);

    const result = await record({ type: "ITEM_ADDED", userId: other.id, foodItemId: item.id });

    expect(result.pointsAwarded).toBe(0);
    expect(await pointsRows(other.id)).toHaveLength(0);
    expect(await pointsRows(owner.id)).toHaveLength(0);
  });
});

describe("points for eating", () => {
  it("pays +10 for a record eaten before the expiry date", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id, { name: "Rice", expiryDate: "2026-11-30" });
    const eaten = await eat(user.id, item, "2026-11-10"); // 20 days left: in time, not a rescue

    const result = await record({ type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id });

    expect(result.pointsAwarded).toBe(10);
    const rows = await pointsRows(user.id);
    expect(rows.map((row) => [row.reason, row.points, row.dedupeKey])).toEqual([
      ["CONSUMED_BEFORE_EXPIRY", 10, `CONSUMED:${eaten.id}`],
    ]);
  });

  it("pays +10 and a +5 rescue bonus when eaten with 0 to 2 days left", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id, { expiryDate: "2026-11-11" });
    const eaten = await eat(user.id, item, "2026-11-10"); // 1 day left: a rescue

    const result = await record({ type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id });

    expect(result.pointsAwarded).toBe(15);
    const rows = await pointsRows(user.id);
    expect(rows.map((row) => [row.reason, row.points, row.dedupeKey]).sort()).toEqual([
      ["CONSUMED_BEFORE_EXPIRY", 10, `CONSUMED:${eaten.id}`],
      ["RESCUE_BONUS", 5, `RESCUE:${eaten.id}`],
    ]);
  });

  it("counts the expiry day itself as in time (0 days left)", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id, { expiryDate: "2026-11-10" });
    const eaten = await eat(user.id, item, "2026-11-10");

    const result = await record({ type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id });
    expect(result.pointsAwarded).toBe(15);
  });

  it("pays nothing for a record eaten after the expiry date", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id, { expiryDate: "2026-11-09" });
    const eaten = await eat(user.id, item, "2026-11-10"); // one day late

    const result = await record({ type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id });

    expect(result).toEqual({ pointsAwarded: 0, unlocked: [] });
    expect(await pointsRows(user.id)).toHaveLength(0);
  });

  it("pays the same record only once", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id, { expiryDate: "2026-11-11" });
    const eaten = await eat(user.id, item, "2026-11-10");
    const event = { type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id } as const;

    expect((await record(event)).pointsAwarded).toBe(15);
    expect((await record(event)).pointsAwarded).toBe(0);
    expect(await pointsRows(user.id)).toHaveLength(2);
    expect(await getPointsTotal(user.id)).toBe(15);
  });

  it("pays nothing for a record that belongs to someone else, or that does not exist", async () => {
    const owner = await createTestUser("Owner");
    const other = await createTestUser("Other");
    const item = await makeItem(owner.id, { expiryDate: "2026-11-30" });
    const eaten = await eat(owner.id, item, "2026-11-10");

    const stolen = await record({ type: "CONSUMED", userId: other.id, consumptionRecordId: eaten.id });
    const missing = await record({ type: "CONSUMED", userId: other.id, consumptionRecordId: "no-such-record" });

    expect(stolen.pointsAwarded).toBe(0);
    expect(missing.pointsAwarded).toBe(0);
    expect(await pointsRows(other.id)).toHaveLength(0);
  });
});

describe("events that pay nothing", () => {
  it("a waste record earns no points and stores no transaction", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id);
    const wasted = await waste(user.id, item, "2026-11-10");

    const result = await record({ type: "WASTED", userId: user.id, wasteRecordId: wasted.id });

    expect(result).toEqual({ pointsAwarded: 0, unlocked: [] });
    expect(await pointsRows(user.id)).toHaveLength(0);
  });

  it("marking a shopping item purchased earns no points by itself", async () => {
    const user = await createTestUser();
    const shopping = await db.shoppingItem.create({
      data: { userId: user.id, name: "Curd", status: "PURCHASED", purchasedAt: new Date() },
    });

    const result = await record({ type: "SHOPPING_PURCHASED", userId: user.id, shoppingItemId: shopping.id });

    expect(result).toEqual({ pointsAwarded: 0, unlocked: [] });
    expect(await pointsRows(user.id)).toHaveLength(0);
  });

  it("deleting an item neither earns points nor takes any back", async () => {
    const user = await createTestUser();
    const item = await makeItem(user.id);
    await record({ type: "ITEM_ADDED", userId: user.id, foodItemId: item.id });

    await db.foodItem.update({ where: { id: item.id }, data: { deletedAt: new Date() } });

    expect(await getPointsTotal(user.id)).toBe(5);
    expect(await pointsRows(user.id)).toHaveLength(1);
  });
});

describe("the points summary", () => {
  it("adds up only the signed-in user's transactions, newest first", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const milk = await makeItem(asha.id, { name: "Milk", expiryDate: "2026-11-11" });
    const eaten = await eat(asha.id, milk, "2026-11-10");
    await record({ type: "ITEM_ADDED", userId: asha.id, foodItemId: milk.id });
    await record({ type: "CONSUMED", userId: asha.id, consumptionRecordId: eaten.id });
    const ravisItem = await makeItem(ravi.id, { name: "Ravi's curd" });
    await record({ type: "ITEM_ADDED", userId: ravi.id, foodItemId: ravisItem.id });

    const summary = await getPointsSummary(asha.id);

    expect(summary.total).toBe(20); // 5 + 10 + 5
    expect(summary.count).toBe(3);
    expect(summary.history).toHaveLength(3);
    expect(summary.history.at(-1)).toMatchObject({ reason: "ITEM_ADDED", points: 5 });
    expect(summary.history.every((entry) => !entry.description.includes("Ravi"))).toBe(true);
    const times = summary.history.map((entry) => entry.createdAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it("is zero with an empty history for a new account", async () => {
    const user = await createTestUser();
    expect(await getPointsSummary(user.id)).toEqual({ total: 0, count: 0, history: [] });
  });

  it("limits the history but not the total", async () => {
    const user = await createTestUser();
    for (const name of ["Milk", "Curd", "Rice"]) {
      const item = await makeItem(user.id, { name });
      await record({ type: "ITEM_ADDED", userId: user.id, foodItemId: item.id });
    }
    const summary = await getPointsSummary(user.id, 2);
    expect(summary.total).toBe(15);
    expect(summary.history).toHaveLength(2);
  });
});
