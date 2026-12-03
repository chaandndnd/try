import { publicApiRoute, readJson } from "@/lib/api";
import { registerSchema, registerUser } from "@/lib/auth/service";
import { startSession } from "@/lib/auth/session";
import { tooManyRequests } from "@/lib/errors";
import { allowAttempt } from "@/lib/rate-limit";

// POST /api/auth/register  { name, email, password }
export const POST = publicApiRoute(
  async ({ req }) => {
    // One limit for the whole app: a household app does not need more than a
    // handful of new accounts a minute.
    if (!allowAttempt("register:all")) throw tooManyRequests();
    const input = await readJson(req, registerSchema);
    const user = await registerUser(input);
    await startSession(user.id);
    return { user };
  },
  { status: 201 },
);
