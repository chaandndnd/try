import "server-only";
import { env } from "./env";

// A small in-memory limiter for the login, register and change-password routes.
// Keys are an account or the whole app, never the caller's address: the app
// has no trusted proxy, so any address it could read is written by the caller. It resets
// when the server restarts, which is fine for an app that runs on one laptop.
// The default limit is AUTH_RATE_LIMIT (10 a minute); the browser tests raise
// it because one test run signs up more accounts than a person would.

const attempts = new Map<string, number[]>();

/** True if this key may make another attempt; records the attempt if so. */
export function allowAttempt(key: string, limit = env.AUTH_RATE_LIMIT, windowMs = 60_000): boolean {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    attempts.set(key, recent);
    return false;
  }
  recent.push(now);
  attempts.set(key, recent);
  return true;
}
