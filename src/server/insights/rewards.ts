import "server-only";
import { Prisma } from "@prisma/client";
import { todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { hasAchievementToUnlock, syncAchievements, type AchievementSyncResult } from "./achievements";
import { awardZeroWasteWeeks, findUnpaidZeroWasteWeeks } from "./zero-waste-week";

// The "catch up" step shared by every place that can pay rewards.
//
// Two rewards are not tied to one single action: zero-waste weeks (a week
// only counts once it is over) and achievements (they depend on totals).
// syncRewards() pays whatever has become due. It runs:
//   - after every activity event (src/server/insights/events.ts), and
//   - when the Dashboard or the Eco Points page loads (refreshRewards below).

/** Pay due zero-waste weeks, then recount achievements and unlock what is due. */
export async function syncRewards(
  tx: Prisma.TransactionClient,
  userId: string,
  today: string = todayIso(),
): Promise<AchievementSyncResult> {
  // Weeks first: the Zero Waste Week achievement counts the weeks paid.
  const weekPoints = await awardZeroWasteWeeks(tx, userId, today);
  const achievements = await syncAchievements(tx, userId);
  return { points: weekPoints + achievements.points, unlocked: achievements.unlocked };
}

/** True for the database's "this key already exists" error. */
function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/**
 * Called when a page loads. It first only LOOKS for something to pay, so a
 * normal page load writes nothing. Only when a week or an achievement is due
 * does it open a transaction and pay.
 *
 * If two pages load at the same moment, both may try to pay the same reward.
 * The unique index lets one through and rejects the other; that rejection is
 * expected and ignored here (the reward has been paid exactly once).
 */
export async function refreshRewards(userId: string, today: string = todayIso()): Promise<void> {
  const unpaidWeeks = await findUnpaidZeroWasteWeeks(db, userId, today);
  const somethingDue = unpaidWeeks.length > 0 || (await hasAchievementToUnlock(db, userId));
  if (!somethingDue) return;
  try {
    await db.$transaction((tx) => syncRewards(tx, userId, today));
  } catch (error) {
    if (!isUniqueConflict(error)) throw error;
  }
}
