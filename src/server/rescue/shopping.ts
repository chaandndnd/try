import "server-only";
import type { ShoppingItem } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { CATEGORIES, SHOPPING_SOURCES, UNITS, type Category, type ShoppingSource, type ShoppingStatus } from "@/lib/constants";
import { describeDaysLeft, todayIso } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { formatAmount, round2 } from "@/lib/format";
import { nameSchema, positiveQuantitySchema } from "@/lib/validation";
import { recordActivity, type ActivityResult } from "@/server/insights/events";
import { getActiveItems } from "@/server/shared/inventory";
import { isUsable, namesOverlap, sameName } from "./matcher";

// The shopping list: add, edit, mark purchased, un-mark, delete.
// Rescue owns the ShoppingItem table; nobody else writes it.
//
// Every function takes the signed-in user's id first and puts it in the
// database filter. Another user's item is "not found" (404), never 403.

export type ShoppingItemDto = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: Category | null;
  status: ShoppingStatus;
  source: ShoppingSource;
  inStockWhenAdded: boolean;
  note: string | null;
  purchasedAt: string | null; // ISO timestamp
  createdAt: string; // ISO timestamp
};

/** What the duplicate warning shows for each matching item in stock. */
export type InStockMatch = { name: string; quantity: number; unit: string; daysLeft: number };

function toDto(row: ShoppingItem): ShoppingItemDto {
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    unit: row.unit,
    category: (row.category as Category | null) ?? null,
    status: row.status as ShoppingStatus,
    source: row.source as ShoppingSource,
    inStockWhenAdded: row.inStockWhenAdded,
    note: row.note,
    purchasedAt: row.purchasedAt ? row.purchasedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const noteSchema = z
  .string()
  .trim()
  .max(200, { error: "Keep the note under 200 characters" })
  .optional(); // an empty string means "no note"

/** The smallest quantity that survives rounding to 2 decimal places. */
const SMALLEST_QUANTITY = 0.01;

const quantitySchema = positiveQuantitySchema.min(SMALLEST_QUANTITY, {
  error: `Quantity must be at least ${SMALLEST_QUANTITY}`,
});

/** Body of POST /api/shopping. */
export const shoppingInputSchema = z.object({
  name: nameSchema,
  quantity: quantitySchema.default(1),
  unit: z.enum(UNITS, { error: "Choose a unit" }).default("pcs"),
  category: z.enum(CATEGORIES, { error: "Choose a category" }).optional(),
  source: z.enum(SHOPPING_SOURCES).default("MANUAL"),
  note: noteSchema,
  /** true = "Add anyway" after the in-stock warning. */
  confirm: z.boolean().optional(),
});

/** Body of PATCH /api/shopping/[id]: change any of these. */
export const shoppingUpdateSchema = z
  .object({
    quantity: quantitySchema.optional(),
    unit: z.enum(UNITS, { error: "Choose a unit" }).optional(),
    note: noteSchema,
    status: z.enum(["PENDING", "PURCHASED"]).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: "Nothing to change",
  });

export type ShoppingInput = z.infer<typeof shoppingInputSchema>;
export type ShoppingUpdate = z.infer<typeof shoppingUpdateSchema>;

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

/** The list in two parts: pending (oldest first) and purchased (newest first). */
export async function listShopping(
  userId: string,
): Promise<{ pending: ShoppingItemDto[]; purchased: ShoppingItemDto[] }> {
  const rows = await db.shoppingItem.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  const pending = rows.filter((row) => row.status === "PENDING").map(toDto);
  const purchased = rows
    .filter((row) => row.status === "PURCHASED")
    .sort((a, b) => (b.purchasedAt?.getTime() ?? 0) - (a.purchasedAt?.getTime() ?? 0))
    .map(toDto);
  return { pending, purchased };
}

// ---------------------------------------------------------------------------
// Add, with the duplicate checks
// ---------------------------------------------------------------------------

/** In-stock items (active, not expired) whose name matches `name`. */
export async function findInStockMatches(
  userId: string,
  name: string,
  today: string = todayIso(),
): Promise<InStockMatch[]> {
  const items = await getActiveItems(userId, today);
  return items
    .filter((item) => isUsable(item) && namesOverlap(item.name, name))
    .map((item) => ({ name: item.name, quantity: item.quantity, unit: item.unit, daysLeft: item.daysLeft }));
}

function describeMatch(match: InStockMatch): string {
  return `${match.name} (${formatAmount(match.quantity, match.unit)}, ${describeDaysLeft(match.daysLeft).toLowerCase()})`;
}

/** The 409 for "you already have this". `fields.items` is the matches as JSON text. */
function alreadyInStock(name: string, matches: InStockMatch[]): AppError {
  const message = `You already have ${matches.map(describeMatch).join(", ")}. Add ${name} anyway?`;
  return new AppError(409, "ALREADY_IN_STOCK", message, { name: message, items: JSON.stringify(matches) });
}

/**
 * Add an item to the list.
 *   - already pending on the list              -> 409 ALREADY_ON_LIST
 *   - matches something in stock, no confirm   -> 409 ALREADY_IN_STOCK (with the matches)
 *   - confirm: true                            -> added, inStockWhenAdded = true
 */
export async function addShoppingItem(
  userId: string,
  input: ShoppingInput,
  today: string = todayIso(),
): Promise<ShoppingItemDto> {
  const pending = await db.shoppingItem.findMany({ where: { userId, status: "PENDING" }, select: { name: true } });
  if (pending.some((row) => sameName(row.name, input.name))) {
    throw new AppError(409, "ALREADY_ON_LIST", `${input.name} is already on your list.`, {
      name: `${input.name} is already on your list.`,
    });
  }

  const matches = await findInStockMatches(userId, input.name, today);
  const inStock = matches.length > 0;
  if (inStock && !input.confirm) throw alreadyInStock(input.name, matches);

  const row = await db.shoppingItem.create({
    data: {
      userId,
      name: input.name,
      quantity: round2(input.quantity),
      unit: input.unit,
      category: input.category ?? null,
      source: input.source,
      inStockWhenAdded: inStock,
      note: input.note || null,
    },
  });
  return toDto(row);
}

// ---------------------------------------------------------------------------
// Change: quantity, mark purchased, un-mark
// ---------------------------------------------------------------------------

const NO_ACTIVITY: ActivityResult = { pointsAwarded: 0, unlocked: [] };

/**
 * Edit an item. `status: "PURCHASED"` marks it bought (sets purchasedAt and
 * calls recordActivity in the same transaction); `status: "PENDING"` un-marks
 * it and sends no event. Marking an already purchased item again does nothing.
 */
export async function updateShoppingItem(
  userId: string,
  id: string,
  input: ShoppingUpdate,
): Promise<{ item: ShoppingItemDto; activity: ActivityResult }> {
  return db.$transaction(async (tx) => {
    const row = await tx.shoppingItem.findFirst({ where: { id, userId } });
    if (!row) throw notFound("Shopping item");

    const data: Parameters<typeof tx.shoppingItem.update>[0]["data"] = {};
    if (input.quantity !== undefined) data.quantity = round2(input.quantity);
    if (input.unit !== undefined) data.unit = input.unit;
    if (input.note !== undefined) data.note = input.note || null;

    const markPurchased = input.status === "PURCHASED" && row.status === "PENDING";
    if (markPurchased) {
      data.status = "PURCHASED";
      data.purchasedAt = new Date();
    } else if (input.status === "PENDING" && row.status === "PURCHASED") {
      data.status = "PENDING";
      data.purchasedAt = null;
    }

    const updated = await tx.shoppingItem.update({ where: { id, userId }, data });
    const activity = markPurchased
      ? await recordActivity(tx, { type: "SHOPPING_PURCHASED", userId, shoppingItemId: id })
      : NO_ACTIVITY;
    return { item: toDto(updated), activity };
  });
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

/** Remove an item from the list for good. */
export async function deleteShoppingItem(userId: string, id: string): Promise<void> {
  const result = await db.shoppingItem.deleteMany({ where: { id, userId } });
  if (result.count !== 1) throw notFound("Shopping item");
}
