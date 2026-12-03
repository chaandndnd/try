import "server-only";
import { z } from "zod";
import { db, type Prisma } from "@/lib/db";
import { CATEGORIES, LIMITS, STORAGE_LOCATIONS, UNITS } from "@/lib/constants";
import { dateToIso, isoToDate } from "@/lib/dates";
import { invalid, notFound } from "@/lib/errors";
import { round2 } from "@/lib/format";
import { isoDateSchema, nameSchema, positiveQuantitySchema, priceSchema } from "@/lib/validation";
import { recordActivity, type ActivityResult } from "@/server/insights/events";
import { toInventoryItem, type InventoryItem } from "@/server/shared/inventory";

// Food items: everything that CHANGES an item. Pantry owns this file.
//
//   createItem   add a new item (earns "item added" points through recordActivity)
//   updateItem   edit an item's details
//   deleteItem   hide an item (soft delete: the row and its records are kept)
//
// Reading items (the list and the detail page) is in ./queries.ts.
// Eating and wasting (the only way stock goes down) is in ./records.ts.
//
// Every function takes the signed-in user's id first and uses it in the
// database filter, so one user can never touch another user's item.

// ---------------------------------------------------------------------------
// Validation: the same rules for the Add form and the Edit form
// ---------------------------------------------------------------------------

/** The smallest quantity that survives rounding to 2 decimal places. */
const SMALLEST_QUANTITY = 0.01;

const quantitySchema = positiveQuantitySchema.min(SMALLEST_QUANTITY, {
  error: `Quantity must be at least ${SMALLEST_QUANTITY}`,
});

const itemFields = {
  name: nameSchema,
  category: z.enum(CATEGORIES, { error: "Choose a category" }),
  quantity: quantitySchema,
  unit: z.enum(UNITS, { error: "Choose a unit" }),
  purchaseDate: isoDateSchema,
  expiryDate: isoDateSchema,
  storageLocation: z.enum(STORAGE_LOCATIONS, { error: "Choose where it is stored" }),
  priceInr: priceSchema,
  notes: z
    .string()
    .trim()
    .max(LIMITS.notesMax, { error: `Keep notes under ${LIMITS.notesMax} characters` })
    .optional()
    .transform((value) => (value ? value : undefined)),
};

/** Dates are YYYY-MM-DD strings, so comparing them as text compares the days. */
function expiryIsNotBeforePurchase(value: { purchaseDate: string; expiryDate: string }): boolean {
  return value.expiryDate >= value.purchaseDate;
}

const bothDatesSchema = z.object({ purchaseDate: isoDateSchema, expiryDate: isoDateSchema });

const expiryRule = {
  path: ["expiryDate"],
  error: "Expiry date cannot be before the purchase date",
  // Zod normally skips a whole-form rule when any field is already wrong.
  // This runs it whenever the two dates themselves are valid, so the user
  // sees every problem in one go instead of one submit at a time.
  when: (payload: { value: unknown }) => bothDatesSchema.safeParse(payload.value).success,
};

/** Body of POST /api/food. */
export const foodItemInputSchema = z.object(itemFields).refine(expiryIsNotBeforePurchase, expiryRule);

/**
 * Body of PATCH /api/food/[id]. The same fields, but quantity may be left
 * out: once an item has eaten or wasted records its quantity is locked.
 */
export const foodItemUpdateSchema = z
  .object({ ...itemFields, quantity: quantitySchema.optional() })
  .refine(expiryIsNotBeforePurchase, expiryRule);

export type FoodItemInput = z.infer<typeof foodItemInputSchema>;
export type FoodItemUpdate = z.infer<typeof foodItemUpdateSchema>;

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createItem(
  userId: string,
  input: FoodItemInput,
): Promise<{ item: InventoryItem; activity: ActivityResult }> {
  const quantity = round2(input.quantity);
  return db.$transaction(async (tx) => {
    const row = await tx.foodItem.create({
      data: {
        userId,
        name: input.name,
        category: input.category,
        quantity,
        initialQuantity: quantity,
        unit: input.unit,
        purchaseDate: isoToDate(input.purchaseDate),
        expiryDate: isoToDate(input.expiryDate),
        storageLocation: input.storageLocation,
        priceInr: round2(input.priceInr),
        notes: input.notes ?? null,
      },
    });
    const activity = await recordActivity(tx, { type: "ITEM_ADDED", userId, foodItemId: row.id });
    return { item: toInventoryItem(row), activity };
  });
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

/** The date of the user's earliest eaten or wasted record for the item, or null if it has none. */
async function earliestRecordDate(
  tx: Prisma.TransactionClient,
  userId: string,
  foodItemId: string,
): Promise<string | null> {
  const [eaten, wasted] = await Promise.all([
    tx.consumptionRecord.findFirst({ where: { foodItemId, userId }, orderBy: { consumedOn: "asc" } }),
    tx.wasteRecord.findFirst({ where: { foodItemId, userId }, orderBy: { wastedOn: "asc" } }),
  ]);
  const dates = [eaten?.consumedOn, wasted?.wastedOn].filter((date) => date !== undefined).map(dateToIso);
  return dates.length === 0 ? null : dates.sort()[0];
}

/**
 * Edit an item. Rules beyond the form validation:
 *   - quantity can change only while the item has no eaten or wasted records;
 *     after that, stock moves only through "I ate this" and "I wasted this"
 *   - the purchase date cannot move to after a day already recorded
 *   - changing the expiry date clears the item's reminders, so the next
 *     syncNotifications() writes the reminder for the new date
 */
export async function updateItem(userId: string, id: string, input: FoodItemUpdate): Promise<InventoryItem> {
  return db.$transaction(async (tx) => {
    const row = await tx.foodItem.findFirst({ where: { id, userId, deletedAt: null } });
    if (!row) throw notFound("Food item");

    const firstRecordDate = await earliestRecordDate(tx, userId, id);
    const hasRecords = firstRecordDate !== null;

    const data: Prisma.FoodItemUpdateInput = {
      name: input.name,
      category: input.category,
      unit: input.unit,
      purchaseDate: isoToDate(input.purchaseDate),
      expiryDate: isoToDate(input.expiryDate),
      storageLocation: input.storageLocation,
      priceInr: round2(input.priceInr),
      notes: input.notes ?? null,
    };

    const newQuantity = input.quantity === undefined ? row.quantity : round2(input.quantity);
    if (newQuantity !== row.quantity) {
      if (hasRecords) {
        throw invalid("Please check the highlighted fields.", {
          quantity: "Quantity is locked once food has been recorded as eaten or wasted",
        });
      }
      data.quantity = newQuantity;
      data.initialQuantity = newQuantity;
    }

    if (firstRecordDate !== null && input.purchaseDate > firstRecordDate) {
      throw invalid("Please check the highlighted fields.", {
        purchaseDate: "Purchase date cannot be after a day you already recorded eating or wasting it",
      });
    }

    const expiryChanged = input.expiryDate !== dateToIso(row.expiryDate);
    if (expiryChanged) {
      await tx.notification.deleteMany({ where: { foodItemId: id, userId } });
    }

    const updated = await tx.foodItem.update({ where: { id, userId }, data });
    return toInventoryItem(updated);
  });
}

// ---------------------------------------------------------------------------
// Delete (soft)
// ---------------------------------------------------------------------------

/**
 * Hide an item from every list. The row stays, with its eaten and wasted
 * records, so analytics, savings and points remain truthful. Reminders the
 * user has not read yet are removed: they would point at a hidden item.
 */
export async function deleteItem(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const result = await tx.foodItem.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (result.count !== 1) throw notFound("Food item");
    await tx.notification.deleteMany({ where: { foodItemId: id, userId, readAt: null } });
  });
}
