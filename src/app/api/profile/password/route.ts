import { apiRoute, readJson } from "@/lib/api";
import { changePassword, changePasswordSchema } from "@/lib/auth/service";
import { startSession } from "@/lib/auth/session";
import { forbidden, tooManyRequests } from "@/lib/errors";
import { allowAttempt } from "@/lib/rate-limit";

// POST /api/profile/password  { currentPassword, newPassword }
// Changes the signed-in user's password.
// -> 200 { changed: true }
// 400 with a message under the field that is wrong (current password
// incorrect, new password too short or the same as the old one).
// 403 for the demo account: its password is fixed.
//
// changePassword() checks the current password and then signs the user out
// on every device. This route then starts a new session, so the browser that
// made the change stays signed in and every other browser has to log in again.

/** Shown by the Profile page too, so the refusal is never a surprise. */
const DEMO_PASSWORD_MESSAGE = "The demo account's password cannot be changed";

export const POST = apiRoute(async ({ req, user }) => {
  // The demo account's sign-in details are printed in the README and on the
  // login page. They must keep working, so this is refused before anything else.
  if (user.isDemo) throw forbidden(DEMO_PASSWORD_MESSAGE);

  const input = await readJson(req, changePasswordSchema);
  // Each wrong guess of the current password counts against the limit.
  if (!allowAttempt(`password:${user.id}`)) throw tooManyRequests();
  await changePassword(user.id, input);
  await startSession(user.id);
  return { changed: true };
});
