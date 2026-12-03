import { apiRoute } from "@/lib/api";
import { requireId } from "@/server/pantry/ids";
import { markNotificationRead } from "@/server/pantry/notifications";

// PATCH /api/notifications/[id]
// Mark one reminder as read. No body is needed: read is the only change
// a reminder can have.
// -> { id, readAt }    404 if the signed-in user has no such reminder
//                      (including an id that could not be a real one).
export const PATCH = apiRoute<{ id: string }>(async ({ params, user }) => {
  return markNotificationRead(user.id, requireId(params.id, "Notification"));
});
