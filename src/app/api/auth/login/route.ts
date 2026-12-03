import { publicApiRoute, readJson } from "@/lib/api";
import { loginSchema, verifyLogin } from "@/lib/auth/service";
import { startSession } from "@/lib/auth/session";
import { tooManyRequests } from "@/lib/errors";
import { env } from "@/lib/env";
import { allowAttempt } from "@/lib/rate-limit";

// POST /api/auth/login  { email, password }
export const POST = publicApiRoute(async ({ req }) => {
  const input = await readJson(req, loginSchema);
  // Limit password guesses: per account, and for the whole app.
  // The caller's address is not used: without a trusted proxy in front, the
  // only "address" available is a header the caller can write themselves.
  if (!allowAttempt("login:all", env.AUTH_RATE_LIMIT * 10)) throw tooManyRequests();
  if (!allowAttempt(`login:${input.email}`)) throw tooManyRequests();
  const user = await verifyLogin(input);
  await startSession(user.id);
  return { user };
});
