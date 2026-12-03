import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Category, ItemStatus, NotificationType } from "@/lib/constants";
import { addDays, dateToIso, daysUntil, isoToDate, todayIso } from "@/lib/dates";
import { notFound } from "@/lib/errors";
import { reminderFor } from "./reminder-rules";

// SEAM: expiry reminders  (contract: context/contracts.md, "Seams")
//
// Reminders are rows in the Notification table. There is no timer and no
// background job: syncNotifications() runs when the app shell loads, when
// the Notifications page or API is opened, and after an item is added or
// edited. It looks at what is in the kitchen today and writes any reminder
// that is due and not there yet.
//
// Why running it twice never makes a duplicate: the table has a unique
// index on (foodItemId, type), so the database itself refuses a second
// "expires tomorrow" for the same item. The code skips reminders it can
// see already exist, and treats the database's refusal as "already there"
// for the rare case of two page loads at the same moment.
//
// Which reminder is due is decided in ./reminder-rules.ts.

/** The furthest stage starts 7 days before the expiry date. */
const REMINDER_WINDOW_DAYS = 7;

/** Prisma's code for "this would break a unique index". */
function isAlreadyThere(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Create any reminders that are now due. Returns how many were created. */
export async function syncNotifications(userId: string, today: string = todayIso()): Promise<number> {
  // Only items still in the kitchen, and only those close enough to matter.
  const items = await db.foodItem.findMany({
    where: {
      userId,
      status: "ACTIVE",
      deletedAt: null,
      expiryDate: { lte: isoToDate(addDays(today, REMINDER_WINDOW_DAYS)) },
    },
    select: { id: true, name: true, expiryDate: true, notifications: { select: { type: true } } },
  });

  let created = 0;
  for (const item of items) {
    const expiryDate = dateToIso(item.expiryDate);
    const reminder = reminderFor(item.name, daysUntil(expiryDate, today), expiryDate);
    if (!reminder) continue;
    if (item.notifications.some((existing) => existing.type === reminder.type)) continue;
    try {
      await db.notification.create({
        data: { userId, foodItemId: item.id, type: reminder.type, title: reminder.title, message: reminder.message },
      });
      created += 1;
    } catch (error) {
      // Another request wrote the same reminder a moment ago: nothing to do.
      if (!isAlreadyThere(error)) throw error;
    }
  }
  return created;
}

/**
 * Reminders that point at a deleted item are never shown or counted.
 * (Deleting an item removes its unread reminders; read ones stay in the table.)
 */
const ITEM_NOT_DELETED = { foodItem: { deletedAt: null } } as const;

export async function getUnreadCount(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, readAt: null, ...ITEM_NOT_DELETED } });
}

// ---------------------------------------------------------------------------
// The Notifications page
// ---------------------------------------------------------------------------

/** One reminder as the Notifications page shows it. */
export type NotificationRow = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  readAt: string | null; // ISO timestamp, null while unread
  createdAt: string; // ISO timestamp
  foodItemId: string;
  foodItemName: string;
  foodItemCategory: Category;
  foodItemStatus: ItemStatus;
  daysLeft: number; // the item's days left today, which may differ from when the reminder was written
};

/** Every reminder the user has: unread ones first, then newest first. */
export async function listNotifications(userId: string, today: string = todayIso()): Promise<NotificationRow[]> {
  const rows = await db.notification.findMany({
    where: { userId, ...ITEM_NOT_DELETED },
    include: { foodItem: { select: { name: true, category: true, status: true, expiryDate: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const all = rows.map((row) => ({
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    message: row.message,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    foodItemId: row.foodItemId,
    foodItemName: row.foodItem.name,
    foodItemCategory: row.foodItem.category as Category,
    foodItemStatus: row.foodItem.status as ItemStatus,
    daysLeft: daysUntil(row.foodItem.expiryDate, today),
  }));
  return [...all.filter((row) => row.readAt === null), ...all.filter((row) => row.readAt !== null)];
}

/**
 * Mark one reminder as read. A reminder that belongs to someone else is
 * "not found", exactly like one that does not exist.
 */
export async function markNotificationRead(userId: string, id: string): Promise<{ id: string; readAt: string }> {
  const row = await db.notification.findFirst({ where: { id, userId } });
  if (!row) throw notFound("Notification");
  if (row.readAt) return { id, readAt: row.readAt.toISOString() }; // already read: keep the first time
  const readAt = new Date();
  await db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt } });
  return { id, readAt: readAt.toISOString() };
}

/** Mark all of the user's unread reminders as read. Returns how many changed. */
export async function markAllNotificationsRead(userId: string): Promise<number> {
  const result = await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  return result.count;
}
