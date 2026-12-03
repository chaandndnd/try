import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  createSessionRecord,
  deleteSessionByToken,
  findUserBySessionToken,
  type SessionUser,
} from "./service";

// The cookie side of sign-in.
//
// The browser holds one cookie with a random token. It is httpOnly, so page
// JavaScript cannot read it. The server looks the token up in the Session
// table on every request: that lookup, not the cookie, decides who you are.

export const SESSION_COOKIE = "gudfood_session";

export type { SessionUser };

async function isHttps(): Promise<boolean> {
  const proto = (await headers()).get("x-forwarded-proto");
  return proto === "https";
}

/** Call after a successful register or login. */
export async function startSession(userId: string): Promise<void> {
  const { token, expiresAt } = await createSessionRecord(userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Plain http is normal on localhost and on a home network; only mark the
    // cookie Secure when the page really was served over https.
    secure: await isHttps(),
    path: "/",
    expires: expiresAt,
  });
}

/** Log out: delete the session row, then the cookie. */
export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSessionByToken(token);
  store.delete(SESSION_COOKIE);
}

/**
 * The signed-in user, or null. Wrapped in React's cache() so that a layout
 * and a page asking in the same request share one database lookup.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return findUserBySessionToken(token);
});

/** For pages: returns the user, or sends the visitor to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
