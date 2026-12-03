import "server-only";
import { isoToDate, startOfWeek, todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { getActiveItems } from "@/server/shared/inventory";
import { getPointsTotal } from "./points";
import { getMoneySaved } from "./savings";
import { getRescueScore } from "./score";

// The seven numbers at the top of the Dashboard. Each one is a query over
// the signed-in user's own rows: nothing is stored and nothing is made up.
//
//   1. Food items      items in the kitchen now (active, not deleted)
//   2. Expiring soon   of those, the ones marked Urgent or Use Soon (0 to 7 days left)
//   3. Expired         of those, the ones whose expiry date has passed
//   4. Food consumed   consumption records, all time (and how many this week)
//   5. Money saved     estimated, all time (and this month): see savings.ts
//   6. Eco points      sum of the points transactions
//   7. Rescue score    0 to 100 or "not enough activity yet": see score.ts

export type DashboardStats = {
  totalItems: number;
  expiringSoon: number;
  expired: number;
  consumedCount: number;
  consumedThisWeek: number;
  moneySavedInr: number;
  moneySavedThisMonthInr: number;
  ecoPoints: number;
  rescueScore: number | null; // null = not enough activity yet
};

export async function getDashboardStats(userId: string, today: string = todayIso()): Promise<DashboardStats> {
  const [items, consumedCount, consumedThisWeek, saved, ecoPoints, score] = await Promise.all([
    getActiveItems(userId, today),
    db.consumptionRecord.count({ where: { userId } }),
    db.consumptionRecord.count({
      where: { userId, consumedOn: { gte: isoToDate(startOfWeek(today)), lte: isoToDate(today) } },
    }),
    getMoneySaved(userId, today),
    getPointsTotal(userId),
    getRescueScore(userId, today),
  ]);
  return {
    totalItems: items.length,
    expiringSoon: items.filter((item) => item.freshness === "URGENT" || item.freshness === "USE_SOON").length,
    expired: items.filter((item) => item.freshness === "EXPIRED").length,
    consumedCount,
    consumedThisWeek,
    moneySavedInr: saved.totalInr,
    moneySavedThisMonthInr: saved.thisMonthInr,
    ecoPoints,
    rescueScore: score.score,
  };
}
