import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { getRecentActivity } from "./activity";
import { recordActivity } from "./events";
import { createdOn, eat, loadAchievementCatalogue, makeItem, removeAchievementCatalogue, waste } from "./test-support";

// The Dashboard's recent-activity list: five kinds of entry, each with the
// points it earned, newest first, and only the signed-in user's own.

beforeAll(loadAchievementCatalogue);
afterAll(removeAchievementCatalogue);

function record(event: Parameters<typeof recordActivity>[1]) {
  return db.$transaction((tx) => recordActivity(tx, event));
}

describe("recent activity", () => {
  it("is empty for a new account", async () => {
    const user = await createTestUser();
    expect(await getRecentActivity(user.id)).toEqual([]);
  });

  it("lists added, eaten, wasted and unlocked entries with the points each earned", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { name: "Milk", quantity: 2, expiryDate: "2026-11-11" });
    await record({ type: "ITEM_ADDED", userId: user.id, foodItemId: milk.id });
    const eaten = await eat(user.id, milk, "2026-11-10", 1);
    await record({ type: "CONSUMED", userId: user.id, consumptionRecordId: eaten.id });
    const wasted = await waste(user.id, milk, "2026-11-12", { quantity: 1, reason: "SPOILED" });
    await record({ type: "WASTED", userId: user.id, wasteRecordId: wasted.id });

    const entries = await getRecentActivity(user.id);
    const byKind = Object.fromEntries(entries.map((entry) => [entry.kind, entry]));

    expect(entries).toHaveLength(4);
    expect(byKind.ITEM_ADDED).toMatchObject({
      title: "Added Milk",
      detail: "2 L, expiry date 11 Nov",
      points: 5,
      href: `/inventory/${milk.id}`,
    });
    expect(byKind.EATEN).toMatchObject({
      title: "Ate 1 L of Milk",
      detail: "A rescue: used with 1 day left",
      points: 15, // +10 in time, +5 rescue bonus, shown on the one line
      href: `/inventory/${milk.id}`,
    });
    expect(byKind.WASTED).toMatchObject({ title: "Wasted 1 L of Milk", detail: "Reason: Spoiled", points: 0 });
    expect(byKind.ACHIEVEMENT).toMatchObject({ title: "Unlocked First Food Rescue", points: 20, href: "/eco" });

    const times = entries.map((entry) => entry.at);
    expect(times).toEqual([...times].sort().reverse());
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
  });

  it("shows a zero-waste week as its own points entry", async () => {
    const user = await createTestUser();
    await createdOn(user.id, "2026-01-01"); // the week below must be after the account's first day
    const rice = await makeItem(user.id, { name: "Rice", quantity: 3, expiryDate: "2027-06-30" });
    for (const day of ["2026-11-02", "2026-11-04", "2026-11-08"]) await eat(user.id, rice, day, 1);
    await record({ type: "ITEM_ADDED", userId: user.id, foodItemId: rice.id });

    const entries = await getRecentActivity(user.id, 20);
    const week = entries.find((entry) => entry.kind === "POINTS");

    expect(week).toMatchObject({
      title: "Zero-waste week",
      detail: "Week of 2 Nov: 3 or more meals, nothing wasted",
      points: 50,
      href: "/eco",
    });
  });

  it("keeps only the newest entries, up to the limit", async () => {
    const user = await createTestUser();
    for (let index = 0; index < 10; index += 1) {
      const item = await makeItem(user.id, { name: `Item ${index}` });
      // Spread the timestamps so "newest" is unambiguous.
      await db.foodItem.update({ where: { id: item.id }, data: { createdAt: new Date(2026, 10, 1 + index, 9) } });
    }

    const entries = await getRecentActivity(user.id);

    expect(entries).toHaveLength(8);
    expect(entries[0].title).toBe("Added Item 9");
    expect(entries[7].title).toBe("Added Item 2");
  });

  it("hides a deleted item but keeps its history, without a link", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { name: "Milk", expiryDate: "2026-12-31" });
    await eat(user.id, milk, "2026-11-10");
    await db.foodItem.update({ where: { id: milk.id }, data: { deletedAt: new Date() } });

    const entries = await getRecentActivity(user.id);

    expect(entries.map((entry) => entry.kind)).toEqual(["EATEN"]);
    expect(entries[0]).toMatchObject({ detail: "Used before its expiry date", href: null });
  });

  it("never shows another user's activity", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const item = await makeItem(ravi.id, { name: "Ravi's curd" });
    await record({ type: "ITEM_ADDED", userId: ravi.id, foodItemId: item.id });

    expect(await getRecentActivity(asha.id)).toEqual([]);
    expect(await getRecentActivity(ravi.id)).toHaveLength(1);
  });
});
