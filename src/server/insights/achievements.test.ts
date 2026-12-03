import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { countProgress, getAchievements, syncAchievements } from "./achievements";
import { recordActivity } from "./events";
import { getPointsTotal } from "./points";
import { refreshRewards } from "./rewards";
import {
  createdOn,
  eat,
  finish,
  loadAchievementCatalogue,
  makeItem,
  pointsRows,
  removeAchievementCatalogue,
  waste,
} from "./test-support";

// AC-32 (server side): progress is counted from the records, an achievement
// unlocks once, and its bonus is paid once.

beforeAll(loadAchievementCatalogue);
afterAll(removeAchievementCatalogue);

function sync(userId: string) {
  return db.$transaction((tx) => syncAchievements(tx, userId));
}

/** `count` records eaten well before expiry, at most 2 per week (so no zero-waste week). */
async function eatInTime(userId: string, count: number) {
  const item = await makeItem(userId, { name: "Rice", quantity: count, expiryDate: "2027-06-30" });
  const days = ["2026-08-03", "2026-08-10", "2026-08-17", "2026-08-24", "2026-08-31", "2026-09-07", "2026-09-14", "2026-09-21"];
  for (let index = 0; index < count; index += 1) {
    await eat(userId, item, days[Math.floor(index / 2)], 1);
  }
}

describe("counting progress from the records", () => {
  it("counts each rule separately and only the user's own rows", async () => {
    const user = await createTestUser();
    const other = await createTestUser("Other");

    // 1 rescue (also counts as eaten in time) + 1 more eaten in time + 1 eaten late.
    const milk = await makeItem(user.id, { quantity: 3, expiryDate: "2026-11-11" });
    await eat(user.id, milk, "2026-11-10", 1); // 1 day left: rescue
    await eat(user.id, milk, "2026-11-01", 1); // 10 days left: in time
    await eat(user.id, milk, "2026-11-13", 1); // late

    // 2 finished items: one clean, one that had waste.
    const clean = await makeItem(user.id, { name: "Curd" });
    await finish(clean);
    const spoiled = await makeItem(user.id, { name: "Spinach" });
    await waste(user.id, spoiled, "2026-11-20");
    await finish(spoiled);

    // Shopping: 2 that count, 1 that was already in stock, 1 still pending.
    await db.shoppingItem.createMany({
      data: [
        { userId: user.id, name: "Atta", status: "PURCHASED" },
        { userId: user.id, name: "Dal", status: "PURCHASED" },
        { userId: user.id, name: "Milk", status: "PURCHASED", inStockWhenAdded: true },
        { userId: user.id, name: "Eggs", status: "PENDING" },
        { userId: other.id, name: "Not mine", status: "PURCHASED" },
      ],
    });

    expect(await countProgress(db, user.id)).toEqual({
      FIRST_FOOD_RESCUE: 1,
      WASTE_WARRIOR: 2,
      SMART_SHOPPER: 2,
      FRESHNESS_CHAMPION: 1,
      ZERO_WASTE_WEEK: 0,
    });
    expect(await countProgress(db, other.id)).toMatchObject({ FIRST_FOOD_RESCUE: 0, WASTE_WARRIOR: 0, SMART_SHOPPER: 1 });
  });
});

describe("unlocking", () => {
  it("unlocks First Food Rescue on the first rescue and pays its bonus once", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { expiryDate: "2026-11-11" });
    const eaten = await eat(user.id, milk, "2026-11-10");
    const event = { type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id } as const;

    const first = await db.$transaction((tx) => recordActivity(tx, event));
    const repeat = await db.$transaction((tx) => recordActivity(tx, event));

    // +10 in time, +5 rescue bonus, +20 achievement bonus.
    expect(first).toEqual({ pointsAwarded: 35, unlocked: [{ code: "FIRST_FOOD_RESCUE", title: "First Food Rescue" }] });
    expect(repeat).toEqual({ pointsAwarded: 0, unlocked: [] });
    const bonusRows = (await pointsRows(user.id)).filter((row) => row.reason === "ACHIEVEMENT");
    expect(bonusRows).toHaveLength(1);
    expect(bonusRows[0]).toMatchObject({ points: 20, dedupeKey: "ACHIEVEMENT:FIRST_FOOD_RESCUE" });
    expect(await getPointsTotal(user.id)).toBe(35);
  });

  it("keeps Waste Warrior locked at 14 and unlocks it at 15", async () => {
    const user = await createTestUser();
    await eatInTime(user.id, 14);

    expect(await sync(user.id)).toEqual({ points: 0, unlocked: [] });
    let warrior = (await getAchievements(user.id)).find((a) => a.code === "WASTE_WARRIOR")!;
    expect(warrior).toMatchObject({ progress: 14, target: 15, unlockedAt: null });

    const item = await makeItem(user.id, { name: "Dal", expiryDate: "2027-06-30" });
    await eat(user.id, item, "2026-09-28");

    expect(await sync(user.id)).toEqual({ points: 50, unlocked: [{ code: "WASTE_WARRIOR", title: "Waste Warrior" }] });
    expect(await sync(user.id)).toEqual({ points: 0, unlocked: [] });
    warrior = (await getAchievements(user.id)).find((a) => a.code === "WASTE_WARRIOR")!;
    expect(warrior.progress).toBe(15);
    expect(warrior.unlockedAt).not.toBeNull();
  });

  it("unlocks Smart Shopper at 10 purchases that were not already in stock", async () => {
    const user = await createTestUser();
    const names = ["Atta", "Dal", "Rice", "Oil", "Salt", "Sugar", "Tea", "Curd", "Onions"];
    await db.shoppingItem.createMany({
      data: [
        ...names.map((name) => ({ userId: user.id, name, status: "PURCHASED" })),
        { userId: user.id, name: "Milk", status: "PURCHASED", inStockWhenAdded: true },
      ],
    });
    expect((await sync(user.id)).unlocked).toEqual([]);

    const tenth = await db.shoppingItem.create({ data: { userId: user.id, name: "Garlic", status: "PURCHASED" } });
    const result = await db.$transaction((tx) =>
      recordActivity(tx, { type: "SHOPPING_PURCHASED", userId: user.id, shoppingItemId: tenth.id }),
    );

    // The event pays nothing itself; the 30 points are the achievement bonus.
    expect(result).toEqual({ pointsAwarded: 30, unlocked: [{ code: "SMART_SHOPPER", title: "Smart Shopper" }] });
  });

  it("unlocks Freshness Champion at 10 items finished with no waste", async () => {
    const user = await createTestUser();
    for (let index = 0; index < 9; index += 1) await finish(await makeItem(user.id, { name: `Item ${index}` }));
    const wasted = await makeItem(user.id, { name: "Wasted one" });
    await waste(user.id, wasted, "2026-11-20");
    await finish(wasted);
    expect((await sync(user.id)).unlocked).toEqual([]);

    await finish(await makeItem(user.id, { name: "Item 10" }));

    expect(await sync(user.id)).toEqual({
      points: 40,
      unlocked: [{ code: "FRESHNESS_CHAMPION", title: "Freshness Champion" }],
    });
  });

  it("does not unlock Zero Waste Week for a week from before the account existed", async () => {
    const user = await createTestUser(); // created now; the meals below are back-dated
    const item = await makeItem(user.id, { quantity: 3, expiryDate: "2027-06-30" });
    for (const day of ["2026-11-02", "2026-11-04", "2026-11-08"]) await eat(user.id, item, day, 1);

    await refreshRewards(user.id);

    expect((await pointsRows(user.id)).filter((row) => row.reason === "ZERO_WASTE_WEEK")).toHaveLength(0);
    const zeroWaste = (await getAchievements(user.id)).find((a) => a.code === "ZERO_WASTE_WEEK")!;
    expect(zeroWaste).toMatchObject({ progress: 0, unlockedAt: null });
  });

  it("unlocks Zero Waste Week when a week is paid, with no separate bonus row", async () => {
    const user = await createTestUser();
    await createdOn(user.id, "2026-01-01");
    const item = await makeItem(user.id, { quantity: 3, expiryDate: "2027-06-30" });
    for (const day of ["2026-11-02", "2026-11-04", "2026-11-08"]) await eat(user.id, item, day, 1);

    await refreshRewards(user.id, "2026-11-09");

    const rows = await pointsRows(user.id);
    // Only the week itself is paid: this achievement's bonus is 0, so it adds no row.
    expect(rows.map((row) => [row.reason, row.points])).toEqual([["ZERO_WASTE_WEEK", 50]]);
    const zeroWaste = (await getAchievements(user.id)).find((a) => a.code === "ZERO_WASTE_WEEK")!;
    expect(zeroWaste.progress).toBe(1);
    expect(zeroWaste.unlockedAt).not.toBeNull();
  });

  it("stays unlocked, and is not paid again, if the count later drops", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { expiryDate: "2026-11-11" });
    const eaten = await eat(user.id, milk, "2026-11-10");
    await sync(user.id);

    await db.consumptionRecord.delete({ where: { id: eaten.id } });
    expect(await sync(user.id)).toEqual({ points: 0, unlocked: [] });
    await eat(user.id, milk, "2026-11-10");
    expect(await sync(user.id)).toEqual({ points: 0, unlocked: [] });

    const rescue = (await getAchievements(user.id)).find((a) => a.code === "FIRST_FOOD_RESCUE")!;
    expect(rescue.unlockedAt).not.toBeNull();
    expect(await getPointsTotal(user.id)).toBe(20);
  });

  it("unlocks on page load an achievement whose target was reached without an event", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { expiryDate: "2026-11-11" });
    await eat(user.id, milk, "2026-11-10");

    await refreshRewards(user.id, "2026-11-10");
    await refreshRewards(user.id, "2026-11-10");

    expect(await getPointsTotal(user.id)).toBe(20);
  });
});

describe("the achievements list", () => {
  it("shows all five for a new account: no progress, nothing unlocked", async () => {
    const user = await createTestUser();
    const list = await getAchievements(user.id);

    expect(list.map((a) => a.code)).toEqual([
      "FIRST_FOOD_RESCUE",
      "WASTE_WARRIOR",
      "SMART_SHOPPER",
      "FRESHNESS_CHAMPION",
      "ZERO_WASTE_WEEK",
    ]);
    for (const achievement of list) {
      expect(achievement.progress).toBe(0);
      expect(achievement.unlockedAt).toBeNull();
      expect(achievement.howToEarn.length).toBeGreaterThan(10);
      expect(achievement.target).toBeGreaterThan(0);
    }
  });

  it("caps the shown progress at the target", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { quantity: 2, expiryDate: "2026-11-11" });
    await eat(user.id, milk, "2026-11-10", 1);
    await eat(user.id, milk, "2026-11-11", 1);
    await sync(user.id);

    const rescue = (await getAchievements(user.id)).find((a) => a.code === "FIRST_FOOD_RESCUE")!;
    expect(rescue).toMatchObject({ progress: 1, target: 1 });
    const saved = await db.userAchievement.findFirstOrThrow({
      where: { userId: user.id, achievement: { code: "FIRST_FOOD_RESCUE" } },
    });
    expect(saved.progress).toBe(2); // the stored value is the real count
  });
});
