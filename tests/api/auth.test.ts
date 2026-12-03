import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createSessionRecord,
  deleteSessionByToken,
  findUserBySessionToken,
  loginSchema,
  registerSchema,
  registerUser,
  verifyLogin,
} from "@/lib/auth/service";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

const newEmail = () => `auth-${randomUUID()}@test.local`;

describe("registration", () => {
  it("stores a bcrypt hash, never the password", async () => {
    const email = newEmail();
    const user = await registerUser({ name: "Asha", email, password: "correct horse" });
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.passwordHash).not.toContain("correct horse");
    expect(row.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(user).toEqual({ id: row.id, email, name: "Asha", isDemo: false });
  });

  it("rejects an email that is already registered", async () => {
    const email = newEmail();
    await registerUser({ name: "One", email, password: "password-1" });
    await expect(registerUser({ name: "Two", email, password: "password-2" })).rejects.toMatchObject({
      status: 409,
      fields: { email: expect.any(String) },
    });
  });

  it("validates name, email and password length", () => {
    const result = registerSchema.safeParse({ name: " ", email: "not-an-email", password: "short" });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["name", "email", "password"]));
  });

  it("treats emails as case-insensitive", () => {
    expect(registerSchema.parse({ name: "A", email: "  Me@Example.COM ", password: "password-1" }).email).toBe(
      "me@example.com",
    );
    expect(loginSchema.parse({ email: "ME@example.com", password: "x" }).email).toBe("me@example.com");
  });
});

describe("login", () => {
  it("accepts the right password and rejects a wrong one with the same message", async () => {
    const email = newEmail();
    await registerUser({ name: "Asha", email, password: "password-1" });
    await expect(verifyLogin({ email, password: "password-1" })).resolves.toMatchObject({ email });

    const wrongPassword = await verifyLogin({ email, password: "password-2" }).catch((error) => error);
    const unknownEmail = await verifyLogin({ email: newEmail(), password: "password-1" }).catch((error) => error);
    expect(wrongPassword).toBeInstanceOf(AppError);
    expect(unknownEmail).toBeInstanceOf(AppError);
    expect(wrongPassword.message).toBe(unknownEmail.message);
  });
});

describe("sessions", () => {
  it("finds the user for a valid token and stores only the token's hash", async () => {
    const user = await registerUser({ name: "Asha", email: newEmail(), password: "password-1" });
    const { token } = await createSessionRecord(user.id);
    expect(await findUserBySessionToken(token)).toMatchObject({ id: user.id });

    const rows = await db.session.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
  });

  it("stops working after logout", async () => {
    const user = await registerUser({ name: "Asha", email: newEmail(), password: "password-1" });
    const { token } = await createSessionRecord(user.id);
    await deleteSessionByToken(token);
    expect(await findUserBySessionToken(token)).toBeNull();
  });

  it("rejects unknown and expired tokens", async () => {
    const user = await registerUser({ name: "Asha", email: newEmail(), password: "password-1" });
    const { token } = await createSessionRecord(user.id);
    await db.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await findUserBySessionToken(token)).toBeNull();
    expect(await findUserBySessionToken("made-up-token")).toBeNull();
    expect(await findUserBySessionToken("")).toBeNull();
    // The expired row is cleaned up.
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("profile changes", () => {
  it("renames the user", async () => {
    const user = await registerUser({ name: "Asha", email: newEmail(), password: "password-1" });
    const { updateUserName } = await import("@/lib/auth/service");
    expect(await updateUserName(user.id, { name: "Asha S" })).toMatchObject({ name: "Asha S" });
  });

  it("changes the password only with the right current password, and ends old sessions", async () => {
    const email = newEmail();
    const user = await registerUser({ name: "Asha", email, password: "password-1" });
    const { changePassword } = await import("@/lib/auth/service");
    const { token } = await createSessionRecord(user.id);

    await expect(
      changePassword(user.id, { currentPassword: "wrong", newPassword: "password-2" }),
    ).rejects.toMatchObject({ status: 400, fields: { currentPassword: expect.any(String) } });
    expect(await findUserBySessionToken(token)).not.toBeNull();

    await changePassword(user.id, { currentPassword: "password-1", newPassword: "password-2" });
    expect(await findUserBySessionToken(token)).toBeNull();
    await expect(verifyLogin({ email, password: "password-2" })).resolves.toMatchObject({ email });
    await expect(verifyLogin({ email, password: "password-1" })).rejects.toBeInstanceOf(AppError);
  });
});
