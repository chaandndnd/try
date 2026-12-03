import { describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { recordActivity } from "./events";
import { getMoneySaved } from "./savings";
import { getRescueScore } from "./score";
import { getDashboardStats } from "./stats";
import { eat, finish, makeItem, waste } from "./test-support";

// AC-29: each of the seven Dashboard numbers equals a query over the user's
// own rows.  AC-34: money saved counts each in-time record once.
// Today is fixed at Thursday 3 Dec 2026 (its week started Monday 30 Nov).

const TODAY = "2026-12-03";

describe("money saved (AC-34)", () => {
  it("is the sum of estimatedValueInr over records eaten before expiry", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { quantity: 4, priceInr: 60, expiryDate: "2026-12-31" }); // Rs 15 a unit
    await eat(user.id, milk, "2026-11-10", 2); // Rs 30
    await eat(user.id, milk, "2026-12-01", 1); // Rs 15
    const bread = await makeItem(user.id, { name: "Bread", priceInr: 100, expiryDate: "2026-11-01" });
    await eat(user.id, bread, "2026-11-05"); // eaten after expiry: adds nothing
    const oldRice = await makeItem(user.id, { name: "Rice", priceInr: 40, purchaseDate: "2026-01-01" });
    await eat(user.id, oldRice, "2026-03-15"); // Rs 40, more than 6 months ago

    const saved = await getMoneySaved(user.id, TODAY);

    const fromDatabase = await db.consumptionRecord.aggregate({
      where: { userId: user.id, beforeExpiry: true },
      _sum: { estimatedValueInr: true },
      _count: true,
    });
    expect(saved.totalInr).toBe(85);
    expect(saved.totalInr).toBe(fromDatabase._sum.estimatedValueInr);
    expect(saved.records).toBe(fromDatabase._count);
    expect(saved.thisMonthInr).toBe(15);
    expect(saved.monthly.map((month) => [month.month, month.label, month.savedInr])).toEqual([
      ["2026-07", "Jul 2026", 0],
      ["2026-08", "Aug 2026", 0],
      ["2026-09", "Sep 2026", 0],
      ["2026-10", "Oct 2026", 0],
      ["2026-11", "Nov 2026", 30],
      ["2026-12", "Dec 2026", 15],
    ]);
  });

  it("is zero, with six empty months, for a new account", async () => {
    const user = await createTestUser();
    const saved = await getMoneySaved(user.id, TODAY);
    expect(saved).toMatchObject({ totalInr: 0, thisMonthInr: 0, records: 0 });
    expect(saved.monthly).toHaveLength(6);
    expect(saved.monthly.every((month) => month.savedInr === 0)).toBe(true);
  });

  it("does not include another user's records", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    await eat(ravi.id, await makeItem(ravi.id, { priceInr: 500 }), "2026-11-10");
    expect((await getMoneySaved(asha.id, TODAY)).totalInr).toBe(0);
    expect((await getMoneySaved(ravi.id, TODAY)).totalInr).toBe(500);
  });
});

describe("the seven dashboard stats (AC-29)", () => {
  it("equal the seeded rows, number by number", async () => {
    const user = await createTestUser();
    const other = await createTestUser("Other");

    // Kitchen: 5 active items (1 fresh, 1 use soon, 2 urgent, 1 expired),
    // plus one finished and one deleted that must not be counted.
    const rice = await makeItem(user.id, { name: "Rice", expiryDate: "2026-12-20", priceInr: 200, quantity: 2 });
    await makeItem(user.id, { name: "Paneer", expiryDate: "2026-12-08" }); // 5 days: Use Soon
    const milk = await makeItem(user.id, { name: "Milk", expiryDate: "2026-12-04", quantity: 2, priceInr: 60 }); // 1 day: Urgent
    await makeItem(user.id, { name: "Curd", expiryDate: "2026-12-03" }); // today: Urgent
    const bread = await makeItem(user.id, { name: "Bread", expiryDate: "2026-12-01", priceInr: 45 }); // Expired
    const juice = await makeItem(user.id, { name: "Juice", expiryDate: "2026-12-15", priceInr: 120 });
    const deleted = await makeItem(user.id, { name: "Deleted", expiryDate: "2026-12-05" });
    await db.foodItem.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });

    // History: 3 consumption records (1 this week), 1 waste record.
    await eat(user.id, juice, "2026-11-12"); // Rs 120, in time
    await finish(juice);
    await eat(user.id, rice, "2026-11-25", 1); // Rs 100, in time
    const milkToday = await eat(user.id, milk, "2026-12-02", 1); // Rs 30, this week, a rescue
    await waste(user.id, bread, "2026-12-02", { quantity: 0.5 });

    // Points: +5 for the milk, +15 for the rescue.
    await db.$transaction(async (tx) => {
      await recordActivity(tx, { type: "ITEM_ADDED", userId: user.id, foodItemId: milk.id });
      await recordActivity(tx, { type: "CONSUMED", userId: user.id, consumptionRecordId: milkToday.id });
    });

    // Someone else's kitchen and history, which must not leak in.
    const theirs = await makeItem(other.id, { name: "Theirs", expiryDate: "2026-12-04", priceInr: 999 });
    await eat(other.id, theirs, "2026-12-02");

    const stats = await getDashboardStats(user.id, TODAY);

    expect(stats).toEqual({
      totalItems: 5,
      expiringSoon: 3,
      expired: 1,
      consumedCount: 3,
      consumedThisWeek: 1,
      moneySavedInr: 250,
      moneySavedThisMonthInr: 30,
      ecoPoints: 20,
      rescueScore: (await getRescueScore(user.id, TODAY)).score,
    });

    // The same numbers, asked of the database directly.
    const active = { userId: user.id, status: "ACTIVE", deletedAt: null };
    const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
    expect(stats.totalItems).toBe(await db.foodItem.count({ where: active }));
    expect(stats.expiringSoon).toBe(
      await db.foodItem.count({ where: { ...active, expiryDate: { gte: day("2026-12-03"), lte: day("2026-12-10") } } }),
    );
    expect(stats.expired).toBe(await db.foodItem.count({ where: { ...active, expiryDate: { lt: day("2026-12-03") } } }));
    expect(stats.consumedCount).toBe(await db.consumptionRecord.count({ where: { userId: user.id } }));
    expect(stats.consumedThisWeek).toBe(
      await db.consumptionRecord.count({ where: { userId: user.id, consumedOn: { gte: day("2026-11-30") } } }),
    );
    const savedSum = await db.consumptionRecord.aggregate({
      where: { userId: user.id, beforeExpiry: true },
      _sum: { estimatedValueInr: true },
    });
    expect(stats.moneySavedInr).toBe(savedSum._sum.estimatedValueInr);
    const pointsSum = await db.ecoPointsTransaction.aggregate({ where: { userId: user.id }, _sum: { points: true } });
    expect(stats.ecoPoints).toBe(pointsSum._sum.points);
    // Score: 2 items' worth eaten in time (1 + 0.5 + 0.5) against 0.5 wasted = 80;
    // 1 rescue against 1 expired = 50; nothing in the 30 days before, so no trend.
    expect(stats.rescueScore).toBe(69); // (50 x 80 + 30 x 50) / 80 = 68.75
  });

  it("are all zero, with no score, for a new account", async () => {
    const user = await createTestUser();
    expect(await getDashboardStats(user.id, TODAY)).toEqual({
      totalItems: 0,
      expiringSoon: 0,
      expired: 0,
      consumedCount: 0,
      consumedThisWeek: 0,
      moneySavedInr: 0,
      moneySavedThisMonthInr: 0,
      ecoPoints: 0,
      rescueScore: null,
    });
  });
});
