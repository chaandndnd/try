import { describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { recordActivity } from "./events";
import { getPointsTotal } from "./points";
import { refreshRewards } from "./rewards";
import { createdOn, eat, makeItem, pointsRows, waste } from "./test-support";
import { awardZeroWasteWeeks, findZeroWasteWeeks, zeroWasteWeeks } from "./zero-waste-week";

// AC-31: +50 for a zero-waste week, paid once per week.
//
// Calendar used below: Monday 2 Nov 2026 to Sunday 8 Nov 2026 is one week;
// Monday 9 Nov starts the next. "Today" is fixed so the answers never change.

const WEEK = { monday: "2026-11-02", wednesday: "2026-11-04", sunday: "2026-11-08" };
const NEXT_MONDAY = "2026-11-09";
const LONG_AGO = "2026-01-01"; // an account that has existed all year

describe("the zero-waste week rule (pure)", () => {
  const threeMeals = [WEEK.monday, WEEK.wednesday, WEEK.sunday];

  it("accepts a finished week with 3 meals and no waste", () => {
    expect(zeroWasteWeeks(threeMeals, [], NEXT_MONDAY, LONG_AGO)).toEqual([WEEK.monday]);
  });

  it("rejects a week that is not finished yet", () => {
    expect(zeroWasteWeeks(threeMeals, [], WEEK.sunday, LONG_AGO)).toEqual([]);
  });

  it("rejects a week with fewer than 3 meals", () => {
    expect(zeroWasteWeeks([WEEK.monday, WEEK.sunday], [], NEXT_MONDAY, LONG_AGO)).toEqual([]);
  });

  it("rejects a week with any waste in it, even on the Sunday", () => {
    expect(zeroWasteWeeks(threeMeals, [WEEK.sunday], NEXT_MONDAY, LONG_AGO)).toEqual([]);
  });

  it("ignores waste that falls in a different week", () => {
    expect(zeroWasteWeeks(threeMeals, ["2026-11-01", NEXT_MONDAY], "2026-11-20", LONG_AGO)).toEqual([WEEK.monday]);
  });

  it("returns every qualifying week, oldest first", () => {
    const earlier = ["2026-10-19", "2026-10-20", "2026-10-21"];
    expect(zeroWasteWeeks([...threeMeals, ...earlier], [], "2026-11-20", LONG_AGO)).toEqual(["2026-10-19", WEEK.monday]);
  });

  it("has nothing to say when there are no records", () => {
    expect(zeroWasteWeeks([], [], NEXT_MONDAY, LONG_AGO)).toEqual([]);
  });

  it("counts a week only if its Monday is on or after the day the account was created", () => {
    // Created on the Monday itself: the week counts.
    expect(zeroWasteWeeks(threeMeals, [], NEXT_MONDAY, WEEK.monday)).toEqual([WEEK.monday]);
    // Created on the Tuesday: the week had already started, so it does not count.
    expect(zeroWasteWeeks(threeMeals, [], NEXT_MONDAY, "2026-11-03")).toEqual([]);
    // Created after the week: records back-dated into it earn nothing.
    expect(zeroWasteWeeks(threeMeals, [], "2026-11-20", "2026-11-18")).toEqual([]);
  });
});

/** A long-standing user who ate three times in the week of 2 Nov 2026 and wasted nothing. */
async function userWithCleanWeek() {
  const user = await createTestUser();
  await createdOn(user.id, LONG_AGO);
  const item = await makeItem(user.id, { quantity: 3, expiryDate: "2026-12-31" });
  for (const day of [WEEK.monday, WEEK.wednesday, WEEK.sunday]) await eat(user.id, item, day, 1);
  return { user, item };
}

describe("paying zero-waste weeks", () => {
  it("pays +50 once the week is over, and only once", async () => {
    const { user } = await userWithCleanWeek();

    const duringTheWeek = await db.$transaction((tx) => awardZeroWasteWeeks(tx, user.id, WEEK.sunday));
    const afterTheWeek = await db.$transaction((tx) => awardZeroWasteWeeks(tx, user.id, NEXT_MONDAY));
    const again = await db.$transaction((tx) => awardZeroWasteWeeks(tx, user.id, "2026-11-20"));

    expect([duringTheWeek, afterTheWeek, again]).toEqual([0, 50, 0]);
    const rows = await pointsRows(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      points: 50,
      reason: "ZERO_WASTE_WEEK",
      dedupeKey: "ZERO_WASTE_WEEK:2026-11-02",
      description: "Zero-waste week starting 2 Nov 2026",
    });
  });

  it("pays nothing for a week with waste in it", async () => {
    const { user, item } = await userWithCleanWeek();
    await waste(user.id, item, "2026-11-05", { quantity: 1 });

    expect(await findZeroWasteWeeks(db, user.id, NEXT_MONDAY)).toEqual([]);
    expect(await db.$transaction((tx) => awardZeroWasteWeeks(tx, user.id, NEXT_MONDAY))).toBe(0);
    expect(await pointsRows(user.id)).toHaveLength(0);
  });

  it("pays nothing for a week with only 2 meals", async () => {
    const user = await createTestUser();
    await createdOn(user.id, LONG_AGO);
    const item = await makeItem(user.id, { quantity: 2 });
    await eat(user.id, item, WEEK.monday, 1);
    await eat(user.id, item, WEEK.sunday, 1);

    expect(await db.$transaction((tx) => awardZeroWasteWeeks(tx, user.id, NEXT_MONDAY))).toBe(0);
  });

  it("does not count another user's meals", async () => {
    const { user } = await userWithCleanWeek();
    const other = await createTestUser("Other");
    await createdOn(other.id, LONG_AGO);

    expect(await db.$transaction((tx) => awardZeroWasteWeeks(tx, other.id, NEXT_MONDAY))).toBe(0);
    expect(await pointsRows(other.id)).toHaveLength(0);
    expect(await findZeroWasteWeeks(db, user.id, NEXT_MONDAY)).toEqual([WEEK.monday]);
  });

  it("is paid by the next activity event after the week ends", async () => {
    const { user } = await userWithCleanWeek();
    const newItem = await makeItem(user.id, { name: "Curd" });

    const result = await db.$transaction((tx) =>
      recordActivity(tx, { type: "ITEM_ADDED", userId: user.id, foodItemId: newItem.id }),
    );

    expect(result.pointsAwarded).toBe(55); // +5 for the item, +50 for the finished week
    expect(await getPointsTotal(user.id)).toBe(55);
  });

  it("is paid when a page loads, and loading again pays nothing more", async () => {
    const { user } = await userWithCleanWeek();

    await refreshRewards(user.id, NEXT_MONDAY);
    await refreshRewards(user.id, NEXT_MONDAY);

    expect(await getPointsTotal(user.id)).toBe(50);
    expect(await pointsRows(user.id)).toHaveLength(1);
  });

  it("is paid once when two pages load at the same moment", async () => {
    const { user } = await userWithCleanWeek();

    await Promise.all([refreshRewards(user.id, NEXT_MONDAY), refreshRewards(user.id, NEXT_MONDAY)]);

    expect(await getPointsTotal(user.id)).toBe(50);
    expect(await pointsRows(user.id)).toHaveLength(1);
  });

  it("writes nothing when a page loads and nothing is due", async () => {
    const user = await createTestUser();
    await refreshRewards(user.id, NEXT_MONDAY);
    expect(await pointsRows(user.id)).toHaveLength(0);
    expect(await db.userAchievement.count({ where: { userId: user.id } })).toBe(0);
  });
});

// Security review S-3: a brand-new account entered back-dated records on a
// made-up item and was paid for eight weeks that ended before it existed.
describe("weeks from before the account existed", () => {
  /** A just-created account with 3 meals back-dated into each of 8 past weeks. */
  async function newAccountWithBackDatedMeals() {
    const user = await createTestUser(); // created now
    const item = await makeItem(user.id, { name: "Imaginary rice", quantity: 1, purchaseDate: "2020-01-01", expiryDate: "2035-01-01" });
    const mondays = ["2026-09-07", "2026-09-14", "2026-09-21", "2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"];
    const records = [];
    for (const monday of mondays) {
      for (const offset of [0, 2, 4]) {
        const day = new Date(`${monday}T00:00:00.000Z`);
        day.setUTCDate(day.getUTCDate() + offset);
        records.push(await eat(user.id, item, day.toISOString().slice(0, 10), 0.01));
      }
    }
    return { user, item, records };
  }

  it("pay nothing, on a page load or on an event", async () => {
    const { user, records } = await newAccountWithBackDatedMeals();

    expect(await findZeroWasteWeeks(db, user.id)).toEqual([]);
    await refreshRewards(user.id);
    const result = await db.$transaction((tx) =>
      recordActivity(tx, { type: "CONSUMED", userId: user.id, consumptionRecordId: records[0].id }),
    );

    // The record itself still earns its +10; no week is paid on top of it.
    expect(result.pointsAwarded).toBe(10);
    const rows = await pointsRows(user.id);
    expect(rows.filter((row) => row.reason === "ZERO_WASTE_WEEK")).toHaveLength(0);
  });

  it("start counting from the first Monday on or after the account's first day", async () => {
    const { user } = await newAccountWithBackDatedMeals();
    // Pretend the account was created on Wednesday 14 Oct 2026: the week of
    // 12 Oct had already started, so the weeks of 19 Oct and 26 Oct are the only ones that count.
    await createdOn(user.id, "2026-10-14");

    expect(await findZeroWasteWeeks(db, user.id, "2026-11-20")).toEqual(["2026-10-19", "2026-10-26"]);
  });
});
