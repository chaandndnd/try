import { describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import {
  expiryByWeek,
  expiryTimeline,
  getAnalytics,
  getDashboardCharts,
  wastedByCategory,
  weeklyEaten,
  weeklyEatenVsWasted,
  weeklyPoints,
  weeklyWasted,
  weeklyWasteShare,
} from "./charts";
import { recentMonths, recentWeeks, weeksAround } from "./periods";
import type { EatenRecord, WastedRecord } from "./records";
import { eat, finish, makeItem, waste } from "./test-support";

// AC-35: every chart series comes from the records, and is empty (not
// invented) when there are none. Today is fixed at Thursday 3 Dec 2026.

const TODAY = "2026-12-03";

const eaten = (day: string, share: number, extra: Partial<EatenRecord> = {}): EatenRecord => ({
  day,
  share,
  valueInr: 0,
  beforeExpiry: true,
  rescued: false,
  category: "DAIRY",
  ...extra,
});

const wasted = (day: string, share: number, extra: Partial<WastedRecord> = {}): WastedRecord => ({
  day,
  share,
  valueInr: 0,
  reason: "EXPIRED",
  category: "DAIRY",
  ...extra,
});

describe("weeks and months", () => {
  it("lists the last weeks by their Monday, oldest first, ending with this week", () => {
    expect(recentWeeks(TODAY, 3)).toEqual([
      { weekStart: "2026-11-16", label: "16 Nov" },
      { weekStart: "2026-11-23", label: "23 Nov" },
      { weekStart: "2026-11-30", label: "30 Nov" },
    ]);
  });

  it("lists weeks on both sides of this week", () => {
    expect(weeksAround(TODAY, 1, 2).map((week) => week.weekStart)).toEqual([
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
  });

  it("lists the last months across a year boundary", () => {
    expect(recentMonths("2026-02-10", 4)).toEqual([
      { month: "2025-11", label: "Nov 2025" },
      { month: "2025-12", label: "Dec 2025" },
      { month: "2026-01", label: "Jan 2026" },
      { month: "2026-02", label: "Feb 2026" },
    ]);
  });
});

describe("chart series (pure)", () => {
  const weeks = recentWeeks(TODAY, 3); // 16 Nov, 23 Nov, 30 Nov

  it("consumption trend: adds up what was eaten in each week", () => {
    const series = weeklyEaten([eaten("2026-11-16", 0.5), eaten("2026-11-22", 1), eaten("2026-12-01", 0.25)], weeks);
    expect(series.map((point) => [point.label, point.eaten, point.records])).toEqual([
      ["16 Nov", 1.5, 2], // Monday and Sunday of the same week
      ["23 Nov", 0, 0],
      ["30 Nov", 0.25, 1],
    ]);
  });

  it("waste trend: adds up what was wasted in each week, with its value", () => {
    const series = weeklyWasted(
      [wasted("2026-11-24", 1, { valueInr: 45 }), wasted("2026-11-26", 0.5, { valueInr: 20.5 }), wasted("2026-11-01", 1)],
      weeks,
    );
    expect(series.map((point) => [point.wasted, point.valueInr, point.records])).toEqual([
      [0, 0, 0],
      [1.5, 65.5, 2],
      [0, 0, 0], // the 1 Nov record is before the range and is left out
    ]);
  });

  it("most-wasted categories: rupees per category, biggest first", () => {
    const series = wastedByCategory([
      wasted("2026-11-24", 1, { valueInr: 30, category: "DAIRY" }),
      wasted("2026-11-25", 1, { valueInr: 80, category: "VEGETABLES" }),
      wasted("2026-11-26", 1, { valueInr: 25, category: "DAIRY" }),
    ]);
    expect(series).toEqual([
      { category: "VEGETABLES", label: "Vegetables", valueInr: 80, records: 1 },
      { category: "DAIRY", label: "Dairy", valueInr: 55, records: 2 },
    ]);
    expect(wastedByCategory([])).toEqual([]);
  });

  it("expiry trend: items by the week of their expiry date, used up or still in the kitchen", () => {
    const series = expiryByWeek(
      [
        { expiryDate: "2026-11-24", status: "FINISHED" },
        { expiryDate: "2026-11-29", status: "ACTIVE" },
        { expiryDate: "2026-12-03", status: "ACTIVE" },
      ],
      weeks,
      TODAY,
    );
    expect(series.map((point) => [point.usedUp, point.inKitchen, point.isThisWeek])).toEqual([
      [0, 0, false],
      [1, 1, false],
      [0, 1, true],
    ]);
  });

  it("eco points: earned per week, with a running total that includes earlier points", () => {
    const series = weeklyPoints(
      [
        { day: "2026-10-01", points: 40 }, // before the chart starts
        { day: "2026-11-17", points: 5 },
        { day: "2026-11-18", points: 10 },
        { day: "2026-12-02", points: 15 },
      ],
      weeks,
    );
    expect(series.map((point) => [point.earned, point.runningTotal])).toEqual([
      [15, 55],
      [0, 55],
      [15, 70],
    ]);
  });

  it("waste-reduction progress: the wasted share of each week, and no value for an empty week", () => {
    const series = weeklyWasteShare(
      [eaten("2026-11-17", 3), eaten("2026-12-01", 1)],
      [wasted("2026-11-18", 1), wasted("2026-11-25", 2)],
      weeks,
    );
    // 1 of 4 wasted = 25%; only waste = 100%; only eaten = 0%.
    expect(series.map((point) => point.wasteSharePercent)).toEqual([25, 100, 0]);
    expect(weeklyWasteShare([], [], weeks).map((point) => point.wasteSharePercent)).toEqual([null, null, null]);
  });

  it("dashboard: eaten against wasted per week", () => {
    const series = weeklyEatenVsWasted([eaten("2026-11-17", 2)], [wasted("2026-11-18", 0.5)], weeks);
    expect(series.map((point) => [point.eaten, point.wasted])).toEqual([
      [2, 0.5],
      [0, 0],
      [0, 0],
    ]);
  });

  it("dashboard: the items due on each of the next 14 days", () => {
    const timeline = expiryTimeline(
      [
        { name: "Curd", expiryDate: "2026-12-03" },
        { name: "Milk", expiryDate: "2026-12-04" },
        { name: "Spinach", expiryDate: "2026-12-04" },
        { name: "Eggs", expiryDate: "2026-12-16" }, // day 13: the last day shown
        { name: "Rice", expiryDate: "2026-12-17" }, // day 14: outside
        { name: "Bread", expiryDate: "2026-12-02" }, // already expired: outside
      ],
      TODAY,
    );
    expect(timeline).toHaveLength(14);
    expect(timeline[0]).toEqual({ date: "2026-12-03", label: "3 Dec", daysLeft: 0, count: 1, names: ["Curd"] });
    expect(timeline[1]).toMatchObject({ count: 2, names: ["Milk", "Spinach"] });
    expect(timeline[13]).toMatchObject({ date: "2026-12-16", count: 1 });
    expect(timeline.reduce((total, day) => total + day.count, 0)).toBe(4);
  });
});

describe("charts from the database", () => {
  it("gives every chart its empty state for a new account", async () => {
    const user = await createTestUser();
    const analytics = await getAnalytics(user.id, TODAY);

    expect(Object.values(analytics).map((chart) => chart.hasData)).toEqual([false, false, false, false, false, false, false]);
    expect(analytics.consumptionTrend.data).toHaveLength(12);
    expect(analytics.wasteTrend.data).toHaveLength(12);
    expect(analytics.wastedCategories.data).toEqual([]);
    expect(analytics.expiryTrend.data).toHaveLength(9);
    expect(analytics.moneySaved.data).toHaveLength(6);
    expect(analytics.pointsEarned.data).toHaveLength(12);
    expect(analytics.wasteReduction.data).toHaveLength(12);

    const dashboard = await getDashboardCharts(user.id, TODAY);
    expect(dashboard.expiryTimeline).toMatchObject({ hasData: false });
    expect(dashboard.expiryTimeline.data).toHaveLength(14);
    expect(dashboard.eatenVsWasted).toMatchObject({ hasData: false });
    expect(dashboard.eatenVsWasted.data).toHaveLength(8);
  });

  it("draws all seven charts from the user's own records", async () => {
    const user = await createTestUser();
    const other = await createTestUser("Other");

    const milk = await makeItem(user.id, { name: "Milk", quantity: 2, priceInr: 60, expiryDate: "2026-12-04" });
    await eat(user.id, milk, "2026-11-24", 1); // week of 23 Nov, share 0.5, Rs 30
    await eat(user.id, milk, "2026-12-02", 1); // week of 30 Nov, share 0.5, Rs 30
    const spinach = await makeItem(user.id, { name: "Spinach", category: "VEGETABLES", priceInr: 40, expiryDate: "2026-11-26" });
    await waste(user.id, spinach, "2026-11-27"); // week of 23 Nov, share 1, Rs 40
    await finish(spinach);
    await db.ecoPointsTransaction.create({
      data: {
        userId: user.id,
        points: 10,
        reason: "CONSUMED_BEFORE_EXPIRY",
        description: "test",
        dedupeKey: "test-1",
        createdAt: new Date(2026, 10, 24, 12), // 24 Nov 2026, midday on this machine
      },
    });

    // Another user's records, which must not appear.
    const theirs = await makeItem(other.id, { name: "Theirs", priceInr: 999, expiryDate: "2026-12-04" });
    await eat(other.id, theirs, "2026-12-02");
    await waste(other.id, theirs, "2026-12-02");

    const analytics = await getAnalytics(user.id, TODAY);
    const lastTwo = <T>(chart: { data: T[] }) => chart.data.slice(-2);

    expect(Object.values(analytics).every((chart) => chart.hasData)).toBe(true);
    expect(lastTwo(analytics.consumptionTrend).map((p) => [p.label, p.eaten, p.records])).toEqual([
      ["23 Nov", 0.5, 1],
      ["30 Nov", 0.5, 1],
    ]);
    expect(lastTwo(analytics.wasteTrend).map((p) => [p.wasted, p.valueInr])).toEqual([
      [1, 40],
      [0, 0],
    ]);
    expect(analytics.wastedCategories.data).toEqual([{ category: "VEGETABLES", label: "Vegetables", valueInr: 40, records: 1 }]);
    const expiryWeek = (weekStart: string) => analytics.expiryTrend.data.find((p) => p.weekStart === weekStart)!;
    expect(expiryWeek("2026-11-23")).toMatchObject({ usedUp: 1, inKitchen: 0, isThisWeek: false });
    expect(expiryWeek("2026-11-30")).toMatchObject({ usedUp: 0, inKitchen: 1, isThisWeek: true });
    expect(lastTwo(analytics.moneySaved).map((p) => [p.month, p.savedInr])).toEqual([
      ["2026-11", 30],
      ["2026-12", 30],
    ]);
    expect(lastTwo(analytics.pointsEarned).map((p) => [p.earned, p.runningTotal])).toEqual([
      [10, 10],
      [0, 10],
    ]);
    // Week of 23 Nov: 1 wasted of 1.5 handled = 67%. Week of 30 Nov: nothing wasted.
    expect(lastTwo(analytics.wasteReduction).map((p) => p.wasteSharePercent)).toEqual([67, 0]);

    const dashboard = await getDashboardCharts(user.id, TODAY);
    expect(dashboard.eatenVsWasted.hasData).toBe(true);
    expect(dashboard.eatenVsWasted.data.slice(-2).map((p) => [p.eaten, p.wasted])).toEqual([
      [0.5, 1],
      [0.5, 0],
    ]);
    expect(dashboard.expiryTimeline.hasData).toBe(true);
    expect(dashboard.expiryTimeline.data[1]).toMatchObject({ date: "2026-12-04", count: 1, names: ["Milk"] });
  });
});
