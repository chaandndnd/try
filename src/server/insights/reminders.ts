import "server-only";
import { db } from "@/lib/db";

// The Dashboard's "Reminders" preview: the newest unread expiry reminders.
//
// Pantry owns the Notification table and the Notifications page. The
// Dashboard only READS it here, with the same filters pantry uses (the
// signed-in user's rows, unread, newest first).

export type ReminderPreview = {
  id: string;
  type: string; // D7 | D3 | D1 | D0 | EXPIRED
  title: string;
  message: string;
  createdAt: string; // ISO timestamp
  foodItemId: string;
  foodItemName: string;
};

export async function getUnreadReminders(userId: string, limit = 4): Promise<ReminderPreview[]> {
  const rows = await db.notification.findMany({
    where: { userId, readAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { foodItem: { select: { name: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
    foodItemId: row.foodItemId,
    foodItemName: row.foodItem.name,
  }));
}
