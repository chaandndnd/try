import "server-only";
import type { Prisma } from "@prisma/client";
import { dateToIso, formatDate, startOfWeek, todayIso } from "@/lib/dates";
import { localDay } from "./periods";
import { awardPoints, dedupeKeys, POINTS } from "./points";

// The zero-waste week rule.
//
// A week runs Monday to Sunday. It is a zero-waste week when:
//   1. it is finished (its Sunday is before today),
//   2. at least 3 consumption records fall in it,
//   3. no waste record falls in it, and
//   4. its Monday is on or after the day the account was created.
// Rule 2 stops an empty week from earning points. Rule 4 stops a new account
// from being paid for weeks before it existed by entering back-dated records.
//
// Each such week pays +50 once (key "ZERO_WASTE_WEEK:<monday>"). There is no
// timer: the check runs whenever an activity is recorded or the Dashboard or
// Eco Points page loads, and it looks at every past week, so a week is paid
// the first time the app is used after it ends.

export const MIN_MEALS_FOR_ZERO_WASTE_WEEK = 3;

/**
 * The pure rule. Given the days food was eaten, the days food was wasted and
 * the day the account was created, return the Monday of every finished week
 * that qualifies, oldest first.
 */
export function zeroWasteWeeks(eatenDays: string[], wastedDays: string[], today: string, accountCreatedOn: string): string[] {
  const thisMonday = startOfWeek(today);
  const mealsPerWeek = new Map<string, number>();
  for (const day of eatenDays) {
    const monday = startOfWeek(day);
    mealsPerWeek.set(monday, (mealsPerWeek.get(monday) ?? 0) + 1);
  }
  const weeksWithWaste = new Set(wastedDays.map(startOfWeek));
  return [...mealsPerWeek.entries()]
    .filter(([monday, meals]) => {
      const finished = monday < thisMonday;
      const accountExisted = monday >= accountCreatedOn;
      return finished && accountExisted && meals >= MIN_MEALS_FOR_ZERO_WASTE_WEEK && !weeksWithWaste.has(monday);
    })
    .map(([monday]) => monday)
    .sort();
}

/** The Mondays of every finished zero-waste week in the user's records. */
export async function findZeroWasteWeeks(
  client: Prisma.TransactionClient,
  userId: string,
  today: string = todayIso(),
): Promise<string[]> {
  const [user, eaten, wasted] = await Promise.all([
    client.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
    client.consumptionRecord.findMany({ where: { userId }, select: { consumedOn: true } }),
    client.wasteRecord.findMany({ where: { userId }, select: { wastedOn: true } }),
  ]);
  if (!user) return [];
  return zeroWasteWeeks(
    eaten.map((record) => dateToIso(record.consumedOn)),
    wasted.map((record) => dateToIso(record.wastedOn)),
    today,
    localDay(user.createdAt),
  );
}

/** Zero-waste weeks that qualify but have not been paid yet. */
export async function findUnpaidZeroWasteWeeks(
  client: Prisma.TransactionClient,
  userId: string,
  today: string = todayIso(),
): Promise<string[]> {
  const weeks = await findZeroWasteWeeks(client, userId, today);
  if (weeks.length === 0) return [];
  const paid = await client.ecoPointsTransaction.findMany({
    where: { userId, reason: "ZERO_WASTE_WEEK" },
    select: { dedupeKey: true },
  });
  const paidKeys = new Set(paid.map((row) => row.dedupeKey));
  return weeks.filter((monday) => !paidKeys.has(dedupeKeys.zeroWasteWeek(monday)));
}

/** Pay +50 for every zero-waste week not paid yet. Returns the points paid. */
export async function awardZeroWasteWeeks(
  tx: Prisma.TransactionClient,
  userId: string,
  today: string = todayIso(),
): Promise<number> {
  let points = 0;
  for (const monday of await findUnpaidZeroWasteWeeks(tx, userId, today)) {
    points += await awardPoints(tx, {
      userId,
      points: POINTS.ZERO_WASTE_WEEK,
      reason: "ZERO_WASTE_WEEK",
      description: `Zero-waste week starting ${formatDate(monday)}`,
      dedupeKey: dedupeKeys.zeroWasteWeek(monday),
    });
  }
  return points;
}
