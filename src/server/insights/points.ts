import "server-only";
import type { Prisma } from "@prisma/client";
import type { PointReason } from "@/lib/constants";
import { db } from "@/lib/db";

// Eco points: the amounts, the "never pay twice" rule, and the read side
// used by the Eco Points page and the Dashboard.
//
// Every award is one row in EcoPointsTransaction. The row carries a
// dedupeKey that names the thing that earned the points, for example
// "CONSUMED:<recordId>". The database has a unique index on
// (userId, dedupeKey), so the same thing can never be paid twice.
//
// Waste records and deletes earn nothing: there is no key for them.

/** How many points each rule pays (context/contracts.md, section 5). */
export const POINTS = {
  ITEM_ADDED: 5,
  CONSUMED_BEFORE_EXPIRY: 10,
  RESCUE_BONUS: 5,
  ZERO_WASTE_WEEK: 50,
} as const;

/** The dedupe key for each kind of award. */
export const dedupeKeys = {
  itemAdded: (foodItemId: string) => `ITEM_ADDED:${foodItemId}`,
  consumed: (consumptionRecordId: string) => `CONSUMED:${consumptionRecordId}`,
  rescue: (consumptionRecordId: string) => `RESCUE:${consumptionRecordId}`,
  zeroWasteWeek: (mondayIso: string) => `ZERO_WASTE_WEEK:${mondayIso}`,
  achievement: (code: string) => `ACHIEVEMENT:${code}`,
};

export type PointsAward = {
  userId: string;
  points: number;
  reason: PointReason;
  description: string; // shown in the points history
  dedupeKey: string;
  foodItemId?: string;
};

/**
 * Pay points once. Returns the points paid: 0 when this key was already paid
 * (or when there is nothing to pay).
 *
 * It looks for the key before inserting instead of catching the unique-index
 * error, because on SQLite a failed statement can spoil the caller's
 * transaction. The unique index is still the final guarantee.
 */
export async function awardPoints(tx: Prisma.TransactionClient, award: PointsAward): Promise<number> {
  if (award.points <= 0) return 0;
  const alreadyPaid = await tx.ecoPointsTransaction.findUnique({
    where: { userId_dedupeKey: { userId: award.userId, dedupeKey: award.dedupeKey } },
    select: { id: true },
  });
  if (alreadyPaid) return 0;
  await tx.ecoPointsTransaction.create({
    data: {
      userId: award.userId,
      points: award.points,
      reason: award.reason,
      description: award.description,
      dedupeKey: award.dedupeKey,
      foodItemId: award.foodItemId ?? null,
    },
  });
  return award.points;
}

export type PointsEntry = {
  id: string;
  points: number;
  reason: PointReason;
  description: string;
  createdAt: string; // ISO timestamp
  foodItemId: string | null;
};

export type PointsSummary = {
  total: number; // every point the user has ever earned
  count: number; // how many awards that is
  history: PointsEntry[]; // newest first
};

/** The user's total points. */
export async function getPointsTotal(userId: string): Promise<number> {
  const sum = await db.ecoPointsTransaction.aggregate({ where: { userId }, _sum: { points: true } });
  return sum._sum.points ?? 0;
}

/** Total points and the newest awards, for the Eco Points page. */
export async function getPointsSummary(userId: string, historyLimit = 50): Promise<PointsSummary> {
  const [sum, rows] = await Promise.all([
    db.ecoPointsTransaction.aggregate({ where: { userId }, _sum: { points: true }, _count: true }),
    db.ecoPointsTransaction.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: historyLimit,
    }),
  ]);
  return {
    total: sum._sum.points ?? 0,
    count: sum._count,
    history: rows.map((row) => ({
      id: row.id,
      points: row.points,
      reason: row.reason as PointReason,
      description: row.description,
      createdAt: row.createdAt.toISOString(),
      foodItemId: row.foodItemId,
    })),
  };
}
