import "server-only";
import type { FoodItem } from "@prisma/client";
import { z } from "zod";
import { db, type Prisma } from "@/lib/db";
import { LIMITS, WASTE_REASONS } from "@/lib/constants";
import { dateToIso, daysBetween, formatDate, isoToDate, todayIso } from "@/lib/dates";
import { invalid, notFound } from "@/lib/errors";
import { formatAmount, round2 } from "@/lib/format";
import { idSchema, isoDateSchema, positiveQuantitySchema } from "@/lib/validation";
import { recordActivity, type ActivityResult } from "@/server/insights/events";
import { toInventoryItem, unitPrice, type InventoryItem } from "@/server/shared/inventory";

// Eating and wasting: the ONLY two ways an item's stock goes down.
//
//   recordConsumption   "I ate this"     -> a ConsumptionRecord
//   recordWaste         "I wasted this"  -> a WasteRecord
//
// Both follow the same five steps:
//   1. Look the item up for this user and check the request against it
//      (does it exist, is the date sensible, is there enough left). These
//      checks exist to give a clear message.
//   2. Open a transaction and take the quantity off the stock with ONE
//      conditional UPDATE: "subtract N where quantity >= N". This is the
//      real guard. If two requests arrive together, the database runs the
//      two UPDATEs one after the other, and the second one finds too little
//      left and changes nothing. Stock can never go below zero.
//   3. If nothing is left, mark the item FINISHED (its history is kept).
//   4. Write the record, with its estimated value fixed at this moment.
//   5. Tell insights (recordActivity) inside the same transaction. Pantry
//      has no points logic: insights decides what, if anything, is earned.
//
// If any step fails, the whole transaction is undone, including step 2.

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/** The smallest quantity that survives rounding to 2 decimal places. */
const SMALLEST_QUANTITY = 0.01;

const recordFields = {
  foodItemId: idSchema,
  quantity: positiveQuantitySchema.min(SMALLEST_QUANTITY, { error: `Quantity must be at least ${SMALLEST_QUANTITY}` }),
  date: isoDateSchema,
};

/** Body of POST /api/consumption. */
export const consumptionInputSchema = z.object(recordFields);

/** Body of POST /api/waste. */
export const wasteInputSchema = z.object({
  ...recordFields,
  reason: z.enum(WASTE_REASONS, { error: "Choose a reason" }),
  note: z
    .string()
    .trim()
    .max(LIMITS.notesMax, { error: `Keep the note under ${LIMITS.notesMax} characters` })
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export type ConsumptionInput = z.infer<typeof consumptionInputSchema>;
export type WasteInput = Omit<z.infer<typeof wasteInputSchema>, "note"> & { note?: string };

export type RecordResult = {
  item: InventoryItem; // the item after the stock change
  recordId: string;
  activity: ActivityResult; // what insights awarded (always nothing for waste)
};

// ---------------------------------------------------------------------------
// Step 1: checks that give a clear message
// ---------------------------------------------------------------------------

/**
 * Finds the user's item and checks the request against it. Returns the
 * quantity rounded to 2 decimals, which is what will be taken off the stock.
 */
async function checkRequest(
  userId: string,
  input: { foodItemId: string; quantity: number; date: string },
  today: string,
): Promise<number> {
  const item = await db.foodItem.findFirst({ where: { id: input.foodItemId, userId, deletedAt: null } });
  if (!item) throw notFound("Food item");

  const fields: Record<string, string> = {};
  if (input.date > today) {
    fields.date = "The date cannot be in the future";
  } else if (input.date < dateToIso(item.purchaseDate)) {
    fields.date = `The date cannot be before you bought it (${formatDate(item.purchaseDate)})`;
  }

  const quantity = round2(input.quantity);
  if (item.status === "FINISHED") {
    fields.quantity = "This item is already finished";
  } else if (quantity > item.quantity) {
    fields.quantity = `Only ${formatAmount(item.quantity, item.unit)} left`;
  }

  if (Object.keys(fields).length > 0) throw invalid("Please check the highlighted fields.", fields);
  return quantity;
}

// ---------------------------------------------------------------------------
// Steps 2 and 3: take the quantity off the stock, safely
// ---------------------------------------------------------------------------

/** Below this, what is left is rounding noise and counts as nothing. */
const NOTHING_LEFT = 0.005;

/**
 * Subtracts `quantity` from the item's stock inside the transaction and
 * returns the item as it is afterwards. Throws if there is not enough left.
 */
async function takeFromStock(
  tx: Prisma.TransactionClient,
  userId: string,
  foodItemId: string,
  quantity: number,
): Promise<FoodItem> {
  // The check (quantity >= N) and the change (subtract N) are one statement,
  // so nothing can slip in between them.
  const taken = await tx.foodItem.updateMany({
    where: { id: foodItemId, userId, deletedAt: null, status: "ACTIVE", quantity: { gte: quantity } },
    data: { quantity: { decrement: quantity } },
  });
  if (taken.count !== 1) {
    throw invalid("Please check the highlighted fields.", {
      quantity: "There is not that much left any more. Refresh the page to see the current stock.",
    });
  }

  const row = await tx.foodItem.findFirstOrThrow({ where: { id: foodItemId, userId } });
  const left = round2(row.quantity);
  if (left < NOTHING_LEFT) {
    // Used up: the item leaves the kitchen list but keeps its records.
    // Reminders the user has not read yet would point at nothing, so they go.
    await tx.notification.deleteMany({ where: { foodItemId, userId, readAt: null } });
    return tx.foodItem.update({
      where: { id: foodItemId, userId },
      data: { quantity: 0, status: "FINISHED", finishedAt: new Date() },
    });
  }
  // Store the rounded figure, so 0.7000000000000001 never reaches the screen.
  return tx.foodItem.update({ where: { id: foodItemId, userId }, data: { quantity: left } });
}

// ---------------------------------------------------------------------------
// "I ate this"
// ---------------------------------------------------------------------------

export async function recordConsumption(
  userId: string,
  input: ConsumptionInput,
  today: string = todayIso(),
): Promise<RecordResult> {
  const quantity = await checkRequest(userId, input, today);

  return db.$transaction(async (tx) => {
    const item = await takeFromStock(tx, userId, input.foodItemId, quantity);

    // How close to the expiry date it was eaten decides what it counts as.
    const daysLeft = daysBetween(input.date, dateToIso(item.expiryDate));
    const beforeExpiry = daysLeft >= 0;
    const record = await tx.consumptionRecord.create({
      data: {
        userId,
        foodItemId: item.id,
        quantity,
        consumedOn: isoToDate(input.date),
        daysLeft,
        beforeExpiry,
        rescued: beforeExpiry && daysLeft <= 2, // eaten while Urgent
        estimatedValueInr: round2(quantity * unitPrice(item)),
      },
    });

    const activity = await recordActivity(tx, { type: "CONSUMED", userId, consumptionRecordId: record.id });
    return { item: toInventoryItem(item, today), recordId: record.id, activity };
  });
}

// ---------------------------------------------------------------------------
// "I wasted this"
// ---------------------------------------------------------------------------

export async function recordWaste(userId: string, input: WasteInput, today: string = todayIso()): Promise<RecordResult> {
  const quantity = await checkRequest(userId, input, today);

  return db.$transaction(async (tx) => {
    const item = await takeFromStock(tx, userId, input.foodItemId, quantity);

    const record = await tx.wasteRecord.create({
      data: {
        userId,
        foodItemId: item.id,
        quantity,
        wastedOn: isoToDate(input.date),
        reason: input.reason,
        estimatedValueInr: round2(quantity * unitPrice(item)),
        note: input.note ?? null,
      },
    });

    // Waste earns nothing, but insights still hears about it (for example
    // a wasted item breaks a zero-waste week).
    const activity = await recordActivity(tx, { type: "WASTED", userId, wasteRecordId: record.id });
    return { item: toInventoryItem(item, today), recordId: record.id, activity };
  });
}
