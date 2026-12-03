import { publicApiRoute } from "@/lib/api";
import { endSession } from "@/lib/auth/session";

// POST /api/auth/logout
// Public on purpose: logging out with an already-expired session must still
// clear the cookie instead of answering 401.
export const POST = publicApiRoute(async () => {
  await endSession();
  return { ok: true };
});
