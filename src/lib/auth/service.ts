import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "../db";
import { env } from "../env";
import { conflict, invalid } from "../errors";
import { emailSchema, nameSchema, passwordSchema } from "../validation";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password";

// Accounts and sessions: the database side of sign-in. Nothing in this file
// touches cookies, so all of it can be tested directly.

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  isDemo: boolean;
};

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: "Enter your password" }).min(1, { error: "Enter your password" }).max(200),
});

const DAY_MS = 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function toSessionUser(user: { id: string; email: string; name: string; isDemo: boolean }): SessionUser {
  return { id: user.id, email: user.email, name: user.name, isDemo: user.isDemo };
}

export async function registerUser(input: z.infer<typeof registerSchema>): Promise<SessionUser> {
  const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    throw conflict("An account with this email already exists.", {
      email: "An account with this email already exists",
    });
  }
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await db.user.create({ data: { name: input.name, email: input.email, passwordHash } });
    return toSessionUser(user);
  } catch (error) {
    // Two sign-ups with the same email at the same moment: the unique index
    // refuses the second one. Report it like any other duplicate.
    if ((error as { code?: string }).code === "P2002") {
      throw conflict("An account with this email already exists.", {
        email: "An account with this email already exists",
      });
    }
    throw error;
  }
}

export async function verifyLogin(input: z.infer<typeof loginSchema>): Promise<SessionUser> {
  const user = await db.user.findUnique({ where: { email: input.email } });
  const matches = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) {
    // The same message for a wrong email and a wrong password.
    throw invalid("Email or password is incorrect.");
  }
  return toSessionUser(user);
}

/** Creates a session row and returns the secret token to put in the cookie. */
export async function createSessionRecord(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * DAY_MS);
  // Housekeeping: this user's sessions that have already run out are removed.
  await db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

/** The user a cookie token belongs to, or null if it is unknown or expired. */
export async function findUserBySessionToken(token: string): Promise<SessionUser | null> {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return toSessionUser(session.user);
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Sign the user out everywhere (used after a password change). */
export async function deleteAllSessionsForUser(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}

// ---- Profile changes (used by the Profile page) ----

export const updateNameSchema = z.object({ name: nameSchema });

export const changePasswordSchema = z.object({
  currentPassword: z.string({ error: "Enter your current password" }).min(1, { error: "Enter your current password" }).max(200),
  newPassword: passwordSchema,
});

export async function updateUserName(userId: string, input: z.infer<typeof updateNameSchema>): Promise<SessionUser> {
  const user = await db.user.update({ where: { id: userId }, data: { name: input.name } });
  return toSessionUser(user);
}

/**
 * Changes the password after checking the current one, then signs the user
 * out everywhere. The caller starts a fresh session for this browser.
 */
export async function changePassword(userId: string, input: z.infer<typeof changePasswordSchema>): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw invalid("Your current password is incorrect.", { currentPassword: "Current password is incorrect" });
  }
  if (input.currentPassword === input.newPassword) {
    throw invalid("Choose a new password.", { newPassword: "Choose a password you have not just used" });
  }
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(input.newPassword) } }),
    db.session.deleteMany({ where: { userId } }),
  ]);
}
