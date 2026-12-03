import "server-only";
import { CATEGORY_LABELS, type Category } from "@/lib/constants";
import { addDays, dateToIso, formatDayMonth, isoToDate, startOfWeek, todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { round2 } from "@/lib/format";
import { getActiveItems, type InventoryItem } from "@/server/shared/inventory";
import { localDay, recentWeeks, weeksAround, type WeekBucket } from "./periods";
import { loadEaten, loadWasted, sumOf, type EatenRecord, type WastedRecord } from "./records";
import { summariseSavings, type MonthlySaving } from "./savings";

// The data behind every chart on the Analytics page and the Dashboard.
//
// Each chart has one small PURE function that turns records into the points
// to draw (tested in charts.test.ts), and the two get...() functions at the
// bottom read the user's records once and call them.
//
// Weekly charts always list every week in their range, with zeros for quiet
// weeks. Amounts are "items' worth" (shares of an item, see records.ts).
// `hasData` tells the page whether to draw the chart or its empty state.

export const TREND_WEEKS = 12; // Analytics page
export const DASHBOARD_WEEKS = 8; // Dashboard waste-reduction chart
export const TIMELINE_DAYS = 14; // Dashboard expiry timeline
export const EXPIRY_WEEKS_EACH_SIDE = 4; // Analytics expiry trend

export type Chart<T> = { data: T[]; hasData: boolean };

const inWeek = (weekStart: string) => (record: { day: string }) => startOfWeek(record.day) === weekStart;

// 1. Consumption trend: how much was eaten each week.
export type ConsumptionPoint = WeekBucket & { eaten: number; records: number };

export function weeklyEaten(eaten: EatenRecord[], weeks: WeekBucket[]): ConsumptionPoint[] {
  return weeks.map((week) => {
    const records = eaten.filter(inWeek(week.weekStart));
    return { ...week, eaten: round2(sumOf(records, (record) => record.share)), records: records.length };
  });
}

// 2. Waste trend: how much was wasted each week, and its estimated value.
export type WastePoint = WeekBucket & { wasted: number; valueInr: number; records: number };

export function weeklyWasted(wasted: WastedRecord[], weeks: WeekBucket[]): WastePoint[] {
  return weeks.map((week) => {
    const records = wasted.filter(inWeek(week.weekStart));
    return {
      ...week,
      wasted: round2(sumOf(records, (record) => record.share)),
      valueInr: round2(sumOf(records, (record) => record.valueInr)),
      records: records.length,
    };
  });
}

// 3. Most-wasted categories: estimated rupees wasted per category, biggest first.
export type CategoryWastePoint = { category: Category; label: string; valueInr: number; records: number };

export function wastedByCategory(wasted: WastedRecord[]): CategoryWastePoint[] {
  const categories = [...new Set(wasted.map((record) => record.category))];
  return categories
    .map((category) => {
      const records = wasted.filter((record) => record.category === category);
      return {
        category,
        label: CATEGORY_LABELS[category] ?? category,
        valueInr: round2(sumOf(records, (record) => record.valueInr)),
        records: records.length,
      };
    })
    .sort((a, b) => b.valueInr - a.valueInr || a.label.localeCompare(b.label));
}

// 4. Expiry trend: how many items reach their expiry date each week, split
//    into those already used up and those still in the kitchen.
export type ExpiryWeekPoint = WeekBucket & { usedUp: number; inKitchen: number; isThisWeek: boolean };
export type ExpiringItem = { expiryDate: string; status: string };

export function expiryByWeek(items: ExpiringItem[], weeks: WeekBucket[], today: string): ExpiryWeekPoint[] {
  const thisMonday = startOfWeek(today);
  return weeks.map((week) => {
    const due = items.filter((item) => startOfWeek(item.expiryDate) === week.weekStart);
    const usedUp = due.filter((item) => item.status === "FINISHED").length;
    return { ...week, usedUp, inKitchen: due.length - usedUp, isThisWeek: week.weekStart === thisMonday };
  });
}

// 6. Eco points: points earned each week and the running total.
export type PointsWeekPoint = WeekBucket & { earned: number; runningTotal: number };
export type PointsOnDay = { day: string; points: number };

export function weeklyPoints(awards: PointsOnDay[], weeks: WeekBucket[]): PointsWeekPoint[] {
  // Points earned before the first week on the chart still count in the total.
  let runningTotal = sumOf(awards.filter((award) => startOfWeek(award.day) < weeks[0].weekStart), (award) => award.points);
  return weeks.map((week) => {
    const earned = sumOf(awards.filter(inWeek(week.weekStart)), (award) => award.points);
    runningTotal += earned;
    return { ...week, earned, runningTotal };
  });
}

// 7. Waste-reduction progress: of everything eaten or wasted in a week, the
//    share that was wasted, in percent. Lower is better. A week with no
//    records has no value (null), not zero.
export type WasteSharePoint = WeekBucket & { wasteSharePercent: number | null };

export function weeklyWasteShare(eaten: EatenRecord[], wasted: WastedRecord[], weeks: WeekBucket[]): WasteSharePoint[] {
  return weeks.map((week) => {
    const eatenShare = sumOf(eaten.filter(inWeek(week.weekStart)), (record) => record.share);
    const wastedShare = sumOf(wasted.filter(inWeek(week.weekStart)), (record) => record.share);
    const handled = eatenShare + wastedShare;
    return { ...week, wasteSharePercent: handled > 0 ? Math.round((100 * wastedShare) / handled) : null };
  });
}

// Dashboard: eaten against wasted, per week.
export type EatenVsWastedPoint = WeekBucket & { eaten: number; wasted: number };

export function weeklyEatenVsWasted(eaten: EatenRecord[], wasted: WastedRecord[], weeks: WeekBucket[]): EatenVsWastedPoint[] {
  return weeks.map((week) => ({
    ...week,
    eaten: round2(sumOf(eaten.filter(inWeek(week.weekStart)), (record) => record.share)),
    wasted: round2(sumOf(wasted.filter(inWeek(week.weekStart)), (record) => record.share)),
  }));
}

// Dashboard: the items due on each of the next 14 days (today included).
export type TimelineDay = { date: string; label: string; daysLeft: number; count: number; names: string[] };

export function expiryTimeline(items: Pick<InventoryItem, "name" | "expiryDate">[], today: string): TimelineDay[] {
  return Array.from({ length: TIMELINE_DAYS }, (_, daysLeft) => {
    const date = addDays(today, daysLeft);
    const due = items.filter((item) => item.expiryDate === date);
    return { date, label: formatDayMonth(date), daysLeft, count: due.length, names: due.map((item) => item.name) };
  });
}

export type Analytics = {
  consumptionTrend: Chart<ConsumptionPoint>;
  wasteTrend: Chart<WastePoint>;
  wastedCategories: Chart<CategoryWastePoint>;
  expiryTrend: Chart<ExpiryWeekPoint>;
  moneySaved: Chart<MonthlySaving>;
  pointsEarned: Chart<PointsWeekPoint>;
  wasteReduction: Chart<WasteSharePoint>;
};

/** The seven Analytics charts, from the user's own records. */
export async function getAnalytics(userId: string, today: string = todayIso()): Promise<Analytics> {
  const weeks = recentWeeks(today, TREND_WEEKS);
  const expiryWeeks = weeksAround(today, EXPIRY_WEEKS_EACH_SIDE, EXPIRY_WEEKS_EACH_SIDE);
  const lastExpiryDay = addDays(expiryWeeks[expiryWeeks.length - 1].weekStart, 6);

  const [eaten, wasted, awards, items] = await Promise.all([
    loadEaten(userId),
    loadWasted(userId),
    db.ecoPointsTransaction.findMany({ where: { userId }, select: { points: true, createdAt: true } }),
    db.foodItem.findMany({
      where: {
        userId,
        deletedAt: null,
        expiryDate: { gte: isoToDate(expiryWeeks[0].weekStart), lte: isoToDate(lastExpiryDay) },
      },
      select: { expiryDate: true, status: true },
    }),
  ]);

  const consumptionTrend = weeklyEaten(eaten, weeks);
  const wasteTrend = weeklyWasted(wasted, weeks);
  const wastedCategories = wastedByCategory(wasted);
  const expiryTrend = expiryByWeek(
    items.map((item) => ({ expiryDate: dateToIso(item.expiryDate), status: item.status })),
    expiryWeeks,
    today,
  );
  const moneySaved = summariseSavings(eaten, today).monthly;
  const pointsEarned = weeklyPoints(
    awards.map((award) => ({ day: localDay(award.createdAt), points: award.points })),
    weeks,
  );
  const wasteReduction = weeklyWasteShare(eaten, wasted, weeks);

  return {
    consumptionTrend: { data: consumptionTrend, hasData: consumptionTrend.some((point) => point.records > 0) },
    wasteTrend: { data: wasteTrend, hasData: wasteTrend.some((point) => point.records > 0) },
    wastedCategories: { data: wastedCategories, hasData: wastedCategories.length > 0 },
    expiryTrend: { data: expiryTrend, hasData: expiryTrend.some((point) => point.usedUp + point.inKitchen > 0) },
    moneySaved: { data: moneySaved, hasData: moneySaved.some((point) => point.savedInr > 0) },
    pointsEarned: { data: pointsEarned, hasData: pointsEarned.some((point) => point.runningTotal > 0) },
    wasteReduction: { data: wasteReduction, hasData: wasteReduction.some((point) => point.wasteSharePercent !== null) },
  };
}

export type DashboardCharts = {
  expiryTimeline: Chart<TimelineDay>;
  eatenVsWasted: Chart<EatenVsWastedPoint>;
};

/** The two Dashboard charts: the 14-day expiry timeline and eaten against wasted. */
export async function getDashboardCharts(userId: string, today: string = todayIso()): Promise<DashboardCharts> {
  const weeks = recentWeeks(today, DASHBOARD_WEEKS);
  const range = { from: weeks[0].weekStart, to: today };
  const [items, eaten, wasted] = await Promise.all([
    getActiveItems(userId, today),
    loadEaten(userId, range),
    loadWasted(userId, range),
  ]);
  const timeline = expiryTimeline(items, today);
  const eatenVsWasted = weeklyEatenVsWasted(eaten, wasted, weeks);
  return {
    expiryTimeline: { data: timeline, hasData: timeline.some((day) => day.count > 0) },
    eatenVsWasted: { data: eatenVsWasted, hasData: eaten.length + wasted.length > 0 },
  };
}
