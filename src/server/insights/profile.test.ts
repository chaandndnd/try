import { describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { changePassword, registerUser, updateUserName, verifyLogin } from "@/lib/auth/service";
import { getAccountFacts } from "./profile";
import { eat, makeItem, waste } from "./test-support";

// AC-36 (server side): the Profile page's account facts, and the two account
// changes it makes through src/lib/auth/service.ts.

describe("account facts", () => {
  it("shows the user's own name, email, start date and counts", async () => {
    const user = await createTestUser("Asha Sharma");
    const other = await createTestUser("Other");
    const milk = await makeItem(user.id, { quantity: 2 });
    await makeItem(user.id, { name: "Curd" });
    await eat(user.id, milk, "2026-11-10", 1);
    await waste(user.id, milk, "2026-11-11", { quantity: 1 });
    await makeItem(other.id, { name: "Not mine" });

    const facts = await getAccountFacts(user.id);

    expect(facts).toEqual({
      name: "Asha Sharma",
      email: user.email,
      isDemo: false,
      memberSince: todayIso(),
      itemsAdded: 2,
      recordsMade: 2,
    });
    // The password hash is never part of what the page receives.
    expect(JSON.stringify(facts)).not.toContain(user.passwordHash);
  });

  it("answers 'not found' for an account that does not exist", async () => {
    await expect(getAccountFacts("no-such-user")).rejects.toMatchObject({ status: 404 });
  });
});

describe("changing the account", () => {
  const newEmail = () => `profile-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;

  it("renames the user and shows the new name in the facts", async () => {
    const user = await createTestUser("Old Name");
    await updateUserName(user.id, { name: "New Name" });
    expect((await getAccountFacts(user.id)).name).toBe("New Name");
  });

  it("changes the password only with the right current password, and ends every session", async () => {
    const email = newEmail();
    const user = await registerUser({ name: "Ravi", email, password: "first-password" });
    await db.session.create({ data: { userId: user.id, tokenHash: `hash-${email}`, expiresAt: new Date(Date.now() + 60_000) } });

    await expect(changePassword(user.id, { currentPassword: "wrong-password", newPassword: "second-password" })).rejects.toMatchObject({
      status: 400,
      fields: { currentPassword: expect.any(String) },
    });
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);

    await changePassword(user.id, { currentPassword: "first-password", newPassword: "second-password" });

    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    await expect(verifyLogin({ email, password: "first-password" })).rejects.toMatchObject({
      message: "Email or password is incorrect.",
    });
    expect((await verifyLogin({ email, password: "second-password" })).id).toBe(user.id);
  });
});
