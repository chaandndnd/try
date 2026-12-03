import "server-only";
import type { Achievement, Prisma, UserAchievement } from "@prisma/client";
import type { AchievementCode } from "@/lib/constants";
import { db } from "@/lib/db";
import { awardPoints, dedupeKeys } from "./points";

// Achievements: progress, unlocking and the read side for the Eco Points page.
//
// Progress is never incremented. Every time it is needed it is counted again
// from the user's records, so it cannot drift away from the truth:
//
//   FIRST_FOOD_RESCUE   consumption records eaten while Urgent (rescued)
//   WASTE_WARRIOR       consumption records eaten before the expiry date
//   SMART_SHOPPER       shopping items purchased that were not already in stock
//   FRESHNESS_CHAMPION  items finished completely with no waste record
//   ZERO_WASTE_WEEK     zero-waste weeks that have been paid
//
// When progress reaches the target the achievement is unlocked: unlockedAt is
// set once and the bonus points are paid once (key "ACHIEVEMENT:<code>").
// An unlocked achievement stays unlocked even if the count later goes down.

export type AchievementProgress = Record<AchievementCode, number>;

/** Count the user's progress towards every achievement from their records. */
export async function countProgress(client: Prisma.TransactionClient, userId: string): Promise<AchievementProgress> {
  const [rescues, eatenInTime, smartPurchases, finishedWithoutWaste, zeroWasteWeeks] = await Promise.all([
    client.consumptionRecord.count({ where: { userId, rescued: true } }),
    client.consumptionRecord.count({ where: { userId, beforeExpiry: true } }),
    client.shoppingItem.count({ where: { userId, status: "PURCHASED", inStockWhenAdded: false } }),
    client.foodItem.count({ where: { userId, status: "FINISHED", wasteRecords: { none: {} } } }),
    client.ecoPointsTransaction.count({ where: { userId, reason: "ZERO_WASTE_WEEK" } }),
  ]);
  return {
    FIRST_FOOD_RESCUE: rescues,
    WASTE_WARRIOR: eatenInTime,
    SMART_SHOPPER: smartPurchases,
    FRESHNESS_CHAMPION: finishedWithoutWaste,
    ZERO_WASTE_WEEK: zeroWasteWeeks,
  };
}

type AchievementState = {
  achievement: Achievement;
  saved: UserAchievement | undefined; // the user's row, if one exists yet
  progress: number; // counted from the records just now
  dueToUnlock: boolean; // target reached and not unlocked yet
};

/** The catalogue, the user's saved rows and the freshly counted progress. */
async function loadAchievementStates(client: Prisma.TransactionClient, userId: string): Promise<AchievementState[]> {
  const [catalogue, progress] = await Promise.all([
    client.achievement.findMany({ orderBy: { position: "asc" }, include: { users: { where: { userId } } } }),
    countProgress(client, userId),
  ]);
  return catalogue.map(({ users, ...achievement }) => {
    const saved = users[0];
    const counted = progress[achievement.code as AchievementCode] ?? 0;
    return {
      achievement,
      saved,
      progress: counted,
      dueToUnlock: counted >= achievement.target && !saved?.unlockedAt,
    };
  });
}

/** True when at least one achievement has reached its target but is not unlocked yet. */
export async function hasAchievementToUnlock(client: Prisma.TransactionClient, userId: string): Promise<boolean> {
  const states = await loadAchievementStates(client, userId);
  return states.some((state) => state.dueToUnlock);
}

export type AchievementSyncResult = {
  points: number; // bonus points paid by this call
  unlocked: { code: string; title: string }[]; // achievements unlocked by this call
};

/**
 * Save the freshly counted progress and unlock whatever is due.
 * Writes only the rows that changed, so calling it again does nothing.
 */
export async function syncAchievements(tx: Prisma.TransactionClient, userId: string): Promise<AchievementSyncResult> {
  const result: AchievementSyncResult = { points: 0, unlocked: [] };
  const now = new Date();

  for (const { achievement, saved, progress, dueToUnlock } of await loadAchievementStates(tx, userId)) {
    if (!saved) {
      await tx.userAchievement.create({
        data: { userId, achievementId: achievement.id, progress, unlockedAt: dueToUnlock ? now : null },
      });
    } else if (saved.progress !== progress || dueToUnlock) {
      await tx.userAchievement.update({
        // userId is repeated here so that every write names its owner.
        where: { id: saved.id, userId },
        data: { progress, ...(dueToUnlock ? { unlockedAt: now } : {}) },
      });
    }
    if (!dueToUnlock) continue;

    result.unlocked.push({ code: achievement.code, title: achievement.title });
    result.points += await awardPoints(tx, {
      userId,
      points: achievement.bonusPoints,
      reason: "ACHIEVEMENT",
      description: `Achievement unlocked: ${achievement.title}`,
      dedupeKey: dedupeKeys.achievement(achievement.code),
    });
  }
  return result;
}

export type AchievementView = {
  code: string;
  title: string;
  description: string;
  howToEarn: string;
  icon: string; // lucide-react icon name
  target: number;
  bonusPoints: number;
  progress: number; // 0 to target, counted from the records
  unlockedAt: string | null; // ISO timestamp, null while locked
};

/** The five achievements with the user's progress, in catalogue order. */
export async function getAchievements(userId: string): Promise<AchievementView[]> {
  const states = await loadAchievementStates(db, userId);
  return states.map(({ achievement, saved, progress }) => {
    const unlockedAt = saved?.unlockedAt ?? null;
    return {
      code: achievement.code,
      title: achievement.title,
      description: achievement.description,
      howToEarn: achievement.howToEarn,
      icon: achievement.icon,
      target: achievement.target,
      bonusPoints: achievement.bonusPoints,
      // Never show more than the target, and never show an unlocked one as incomplete.
      progress: unlockedAt ? achievement.target : Math.min(progress, achievement.target),
      unlockedAt: unlockedAt ? unlockedAt.toISOString() : null,
    };
  });
}
