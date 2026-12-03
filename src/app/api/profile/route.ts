import { apiRoute, readJson } from "@/lib/api";
import { updateNameSchema, updateUserName } from "@/lib/auth/service";
import { forbidden } from "@/lib/errors";

// PATCH /api/profile  { name }
// Changes the signed-in user's display name.
// -> 200 { user: { id, email, name, isDemo } }
// 400 with a message under "name" if it is blank or too long.
// 403 for the demo account: its name is fixed.
// The user id always comes from the session, never from the request.
export const PATCH = apiRoute(async ({ req, user }) => {
  // Anyone can sign in to the demo account (its details are public), so a
  // visitor must not be able to rename it. Refused before anything is read.
  if (user.isDemo) throw forbidden("The demo account's name cannot be changed");

  const input = await readJson(req, updateNameSchema);
  return { user: await updateUserName(user.id, input) };
});
