import "server-only";
import type { Prisma } from "@prisma/client";
import { awardPoints, dedupeKeys, POINTS } from "./points";
import { syncRewards } from "./rewards";

// SEAM: activity events  (contract: context/contracts.md, "Seams")
//
// Pantry and rescue call recordActivity() inside the same database
// transaction as the change that caused it, passing the transaction client.
// This file turns the event into eco points and achievement unlocks.
//
// What each event pays:
//   ITEM_ADDED          +5
//   CONSUMED            +10 if eaten before the expiry date, and +5 more if
//                       it was a rescue (eaten with 0 to 2 days left)
//   WASTED              nothing
//   SHOPPING_PURCHASED  nothing by itself (it counts towards Smart Shopper)
//
// After every event the zero-waste weeks and achievements are checked again
// (src/server/insights/rewards.ts).
//
// It can be called twice with the same event: every award has a dedupe
// key, so the repeat pays nothing. It never throws for "nothing to award".

export type ActivityEvent =
  | { type: "ITEM_ADDED"; userId: string; foodItemId: string }
  | { type: "CONSUMED"; userId: string; consumptionRecordId: string }
  | { type: "WASTED"; userId: string; wasteRecordId: string }
  | { type: "SHOPPING_PURCHASED"; userId: string; shoppingItemId: string };

export type ActivityResult = {
  pointsAwarded: number; // total points this event earned (0 if none)
  unlocked: { code: string; title: string }[]; // achievements unlocked by this event
};

export async function recordActivity(
  tx: Prisma.TransactionClient,
  event: ActivityEvent,
): Promise<ActivityResult> {
  const eventPoints = await payForEvent(tx, event);
  const rewards = await syncRewards(tx, event.userId);
  return { pointsAwarded: eventPoints + rewards.points, unlocked: rewards.unlocked };
}

/** The points earned directly by one event. */
async function payForEvent(tx: Prisma.TransactionClient, event: ActivityEvent): Promise<number> {
  switch (event.type) {
    case "ITEM_ADDED":
      return payForItemAdded(tx, event.userId, event.foodItemId);
    case "CONSUMED":
      return payForConsumption(tx, event.userId, event.consumptionRecordId);
    case "WASTED":
    case "SHOPPING_PURCHASED":
      return 0;
  }
}

async function payForItemAdded(tx: Prisma.TransactionClient, userId: string, foodItemId: string): Promise<number> {
  // Filtered by userId: an id that belongs to someone else earns nothing.
  const item = await tx.foodItem.findFirst({ where: { id: foodItemId, userId }, select: { id: true, name: true } });
  if (!item) return 0;
  return awardPoints(tx, {
    userId,
    points: POINTS.ITEM_ADDED,
    reason: "ITEM_ADDED",
    description: `Added ${item.name} to your kitchen`,
    dedupeKey: dedupeKeys.itemAdded(item.id),
    foodItemId: item.id,
  });
}

async function payForConsumption(tx: Prisma.TransactionClient, userId: string, recordId: string): Promise<number> {
  const record = await tx.consumptionRecord.findFirst({
    where: { id: recordId, userId },
    select: { id: true, beforeExpiry: true, rescued: true, foodItemId: true, foodItem: { select: { name: true } } },
  });
  // Eaten after the expiry date: recorded, but it earns no points.
  if (!record || !record.beforeExpiry) return 0;

  let points = await awardPoints(tx, {
    userId,
    points: POINTS.CONSUMED_BEFORE_EXPIRY,
    reason: "CONSUMED_BEFORE_EXPIRY",
    description: `Ate ${record.foodItem.name} before its expiry date`,
    dedupeKey: dedupeKeys.consumed(record.id),
    foodItemId: record.foodItemId,
  });
  if (record.rescued) {
    points += await awardPoints(tx, {
      userId,
      points: POINTS.RESCUE_BONUS,
      reason: "RESCUE_BONUS",
      description: `Rescue bonus: ${record.foodItem.name} was used with 2 days or less to go`,
      dedupeKey: dedupeKeys.rescue(record.id),
      foodItemId: record.foodItemId,
    });
  }
  return points;
}
