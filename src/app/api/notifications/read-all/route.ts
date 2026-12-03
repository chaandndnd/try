import { apiRoute } from "@/lib/api";
import { markAllNotificationsRead } from "@/server/pantry/notifications";

// POST /api/notifications/read-all
// Mark every unread reminder of the signed-in user as read.
// -> { updated }   how many reminders changed
export const POST = apiRoute(async ({ user }) => {
  return { updated: await markAllNotificationsRead(user.id) };
});
