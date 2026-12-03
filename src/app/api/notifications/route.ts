import { apiRoute } from "@/lib/api";
import { getUnreadCount, listNotifications, syncNotifications } from "@/server/pantry/notifications";

// GET /api/notifications
// The signed-in user's reminders: unread first, then newest first.
// Reminders that have become due are created first, so the answer is current.
// -> { notifications: NotificationRow[], unreadCount }
export const GET = apiRoute(async ({ user }) => {
  await syncNotifications(user.id);
  const notifications = await listNotifications(user.id);
  return { notifications, unreadCount: await getUnreadCount(user.id) };
});
