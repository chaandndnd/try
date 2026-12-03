import { describe, expect, it } from "vitest";
import { createTestItem, createTestUser } from "@tests/helpers/factories";
import { addDays, todayIso } from "@/lib/dates";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { deleteItem, foodItemUpdateSchema, updateItem } from "@/server/pantry/items";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  syncNotifications,
} from "@/server/pantry/notifications";
import { getRecentNotifications } from "@/server/pantry/queries";
import { recordConsumption } from "@/server/pantry/records";
import { reminderFor, reminderStage } from "@/server/pantry/reminder-rules";

// Tests for expiry reminders: the stage rule, creating them without
// duplicates, the clean-up rules, the Notifications page reads, and the
// ownership rule.

const today = todayIso();

/** Runs the promise and returns the AppError it rejects with. */
async function rejection(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("Expected the call to be rejected, but it succeeded");
}

const typesFor = async (foodItemId: string) =>
  (await db.notification.findMany({ where: { foodItemId }, orderBy: { type: "asc" } })).map((row) => row.type);

/** A reminder row written directly, with a chosen age, for the read tests. */
function addReminder(
  userId: string,
  foodItemId: string,
  type: string,
  options: { minutesAgo?: number; read?: boolean } = {},
) {
  return db.notification.create({
    data: {
      userId,
      foodItemId,
      type,
      title: `${type} title`,
      message: `${type} message`,
      createdAt: new Date(Date.now() - (options.minutesAgo ?? 0) * 60_000),
      readAt: options.read ? new Date() : null,
    },
  });
}

describe("the reminder rule (AC-18)", () => {
  it.each([
    [30, null],
    [8, null],
    [7, "D7"],
    [4, "D7"],
    [3, "D3"],
    [2, "D3"],
    [1, "D1"],
    [0, "D0"],
    [-1, "EXPIRED"],
    [-40, "EXPIRED"],
  ])("%i days left -> %s", (daysLeft, stage) => {
    expect(reminderStage(daysLeft)).toBe(stage);
    expect(reminderFor("Milk", daysLeft, "2026-12-10")?.type ?? null).toBe(stage);
  });

  it("puts the name first, says what to do, and never mentions safety", () => {
    expect(reminderFor("Milk", 1, "2026-12-04")).toEqual({
      type: "D1",
      title: "Milk: expiring tomorrow",
      message: "Plan a meal for today or tomorrow, or find a recipe in Rescue My Food.",
    });
    expect(reminderFor("Curd", 0, "2026-12-03")).toEqual({
      type: "D0",
      title: "Curd: expiring today",
      message: "Today is the date you entered. Plan a meal for today, or find a recipe in Rescue My Food.",
    });
    expect(reminderFor("Bananas", 3, "2026-12-06")).toEqual({
      type: "D3",
      title: "Bananas: expiring within 3 days",
      message:
        "The date you entered is 6 Dec 2026. Plan a meal in the next couple of days, or find a recipe in Rescue My Food.",
    });
    expect(reminderFor("Tomatoes", 6, "2026-12-09")).toEqual({
      type: "D7",
      title: "Tomatoes: expiring within a week",
      message: "The date you entered is 9 Dec 2026. Plan a meal this week, or find a recipe in Rescue My Food.",
    });
    expect(reminderFor("Bread", -2, "2026-12-01")).toEqual({
      type: "EXPIRED",
      title: "Bread: past its expiry date",
      message:
        "The date you entered was 1 Dec 2026. Take a look yourself, then record what happened, eaten or wasted, so your inventory stays accurate.",
    });
  });

  it("reads correctly for singular and plural names: no verb to agree, no 'it', no safety claim", () => {
    for (const daysLeft of [7, 3, 1, 0, -1]) {
      const reminder = reminderFor("Tomatoes", daysLeft, "2026-12-10")!;
      const text = `${reminder.title} ${reminder.message}`;
      expect(reminder.title.startsWith("Tomatoes: ")).toBe(true);
      expect(text).not.toMatch(/\b(it|expires|is past)\b/i);
      expect(text).not.toMatch(/safe|unsafe|safety/i);
    }
  });
});

describe("creating reminders (AC-18)", () => {
  it("creates one reminder for each item at its stage, and none for an item far from expiry", async () => {
    const user = await createTestUser();
    const expected: [string, number, string | null][] = [
      ["Rice", 30, null],
      ["Paneer", 7, "D7"],
      ["Spinach", 3, "D3"],
      ["Milk", 1, "D1"],
      ["Curd", 0, "D0"],
      ["Bread", -1, "EXPIRED"],
    ];
    const ids = new Map<string, string>();
    for (const [name, expiresIn] of expected) {
      ids.set(name, (await createTestItem(user.id, { name, expiresIn, boughtAgo: 3 })).id);
    }

    expect(await syncNotifications(user.id)).toBe(5);

    for (const [name, , stage] of expected) {
      expect(await typesFor(ids.get(name)!)).toEqual(stage ? [stage] : []);
    }
    const milk = await db.notification.findFirstOrThrow({ where: { foodItemId: ids.get("Milk")! } });
    expect(milk).toMatchObject({ userId: user.id, title: "Milk: expiring tomorrow", readAt: null });
  });

  it("running it twice creates no duplicates", async () => {
    const user = await createTestUser();
    for (const expiresIn of [7, 3, 1, 0, -1]) await createTestItem(user.id, { expiresIn, boughtAgo: 3 });

    expect(await syncNotifications(user.id)).toBe(5);
    expect(await syncNotifications(user.id)).toBe(0);
    expect(await db.notification.count({ where: { userId: user.id } })).toBe(5);
  });

  it("several runs at the same moment still create each reminder once", async () => {
    const user = await createTestUser();
    for (const expiresIn of [6, 2, 1, 0, -3]) await createTestItem(user.id, { expiresIn, boughtAgo: 3 });

    const created = await Promise.all([1, 2, 3, 4].map(() => syncNotifications(user.id)));

    expect(created.reduce((sum, count) => sum + count, 0)).toBe(5);
    expect(await db.notification.count({ where: { userId: user.id } })).toBe(5);
  });

  it("the database itself refuses a second reminder for the same item and stage", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id);
    await addReminder(user.id, item.id, "D1");
    await expect(addReminder(user.id, item.id, "D1")).rejects.toMatchObject({ code: "P2002" });
  });

  it("follows a fixed 'today': a new stage is added as the days pass, earlier stages are not back-filled", async () => {
    const user = await createTestUser();
    const item = await createTestItem(user.id, { name: "Cheese", expiresIn: 10 });

    expect(await syncNotifications(user.id, today)).toBe(0); // 10 days left
    expect(await syncNotifications(user.id, addDays(today, 4))).toBe(1); // 6 days left
    expect(await typesFor(item.id)).toEqual(["D7"]);
    // The app is not opened for a while: 1 day left. Only "tomorrow" is written, D3 is skipped.
    expect(await syncNotifications(user.id, addDays(today, 9))).toBe(1);
    expect(await typesFor(item.id)).toEqual(["D1", "D7"]);
    expect(await syncNotifications(user.id, addDays(today, 11))).toBe(1);
    expect(await typesFor(item.id)).toEqual(["D1", "D7", "EXPIRED"]);
  });

  it("milk added with one day left gets only 'expiring tomorrow'", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id, { name: "Milk", expiresIn: 1, boughtAgo: 0 });
    await syncNotifications(user.id);
    expect(await typesFor(milk.id)).toEqual(["D1"]);
  });

  it("skips finished and deleted items, and other users' items", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const finished = await createTestItem(asha.id, { name: "Finished juice", expiresIn: 1 });
    await db.foodItem.update({ where: { id: finished.id }, data: { status: "FINISHED", quantity: 0 } });
    const deleted = await createTestItem(asha.id, { name: "Deleted bread", expiresIn: 0 });
    await db.foodItem.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    const ravis = await createTestItem(ravi.id, { name: "Ravi's milk", expiresIn: 1 });

    expect(await syncNotifications(asha.id)).toBe(0);
    expect(await db.notification.count({ where: { userId: asha.id } })).toBe(0);
    expect(await typesFor(ravis.id)).toEqual([]);

    expect(await syncNotifications(ravi.id)).toBe(1);
    const row = await db.notification.findFirstOrThrow({ where: { foodItemId: ravis.id } });
    expect(row.userId).toBe(ravi.id);
    expect(await db.notification.count({ where: { userId: asha.id } })).toBe(0);
  });
});

describe("keeping reminders in step with the item", () => {
  const edit = (expiresIn: number) =>
    foodItemUpdateSchema.parse({
      name: "Milk",
      category: "DAIRY",
      unit: "L",
      purchaseDate: addDays(today, -1),
      expiryDate: addDays(today, expiresIn),
      storageLocation: "REFRIGERATOR",
      priceInr: 60,
    });

  it("a new expiry date replaces the item's reminders with the one for the new date", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id, { name: "Milk", expiresIn: 1 });
    await syncNotifications(user.id);
    expect(await typesFor(milk.id)).toEqual(["D1"]);

    await updateItem(user.id, milk.id, edit(5));
    await syncNotifications(user.id);
    expect(await typesFor(milk.id)).toEqual(["D7"]);

    await updateItem(user.id, milk.id, edit(20));
    await syncNotifications(user.id);
    expect(await typesFor(milk.id)).toEqual([]);
  });

  it("finishing or deleting an item removes its unread reminders", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id, { name: "Milk", expiresIn: 1, quantity: 1 });
    const curd = await createTestItem(user.id, { name: "Curd", expiresIn: 0 });
    await syncNotifications(user.id);
    expect(await getUnreadCount(user.id)).toBe(2);

    await recordConsumption(user.id, { foodItemId: milk.id, quantity: 1, date: today });
    expect(await getUnreadCount(user.id)).toBe(1);
    await deleteItem(user.id, curd.id);
    expect(await getUnreadCount(user.id)).toBe(0);

    // And nothing brings them back.
    expect(await syncNotifications(user.id)).toBe(0);
  });
});

describe("reading reminders (AC-19)", () => {
  it("lists unread reminders first, then newest first, each with its item", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id, { name: "Milk", category: "DAIRY", expiresIn: 1 });
    const bread = await createTestItem(user.id, { name: "Bread", category: "GRAINS", expiresIn: -2, boughtAgo: 6 });
    await addReminder(user.id, milk.id, "D3", { minutesAgo: 30, read: true });
    await addReminder(user.id, milk.id, "D1", { minutesAgo: 20 });
    await addReminder(user.id, bread.id, "D0", { minutesAgo: 10, read: true });
    await addReminder(user.id, bread.id, "EXPIRED", { minutesAgo: 5 });

    const rows = await listNotifications(user.id);
    expect(rows.map((row) => [row.type, row.readAt === null])).toEqual([
      ["EXPIRED", true],
      ["D1", true],
      ["D0", false],
      ["D3", false],
    ]);
    expect(rows[0]).toMatchObject({
      foodItemId: bread.id,
      foodItemName: "Bread",
      foodItemCategory: "GRAINS",
      foodItemStatus: "ACTIVE",
      daysLeft: -2,
      title: "EXPIRED title",
      message: "EXPIRED message",
    });
    expect(await getUnreadCount(user.id)).toBe(2);
  });

  it("leaves out reminders whose item was deleted", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id, { name: "Milk" });
    await addReminder(user.id, milk.id, "D1", { read: true });
    await deleteItem(user.id, milk.id);
    expect(await listNotifications(user.id)).toEqual([]);
    expect(await getRecentNotifications(user.id, 5)).toEqual([]);
    expect(await getUnreadCount(user.id)).toBe(0);
  });

  it("getRecentNotifications gives the newest few in the contract's shape", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id, { name: "Milk" });
    await addReminder(user.id, milk.id, "D7", { minutesAgo: 30 });
    await addReminder(user.id, milk.id, "D3", { minutesAgo: 20, read: true });
    const newest = await addReminder(user.id, milk.id, "D1", { minutesAgo: 10 });

    const recent = await getRecentNotifications(user.id, 2);
    expect(recent.map((row) => row.type)).toEqual(["D1", "D3"]);
    expect(recent[0]).toEqual({
      id: newest.id,
      type: "D1",
      title: "D1 title",
      message: "D1 message",
      readAt: null,
      createdAt: newest.createdAt.toISOString(),
      foodItemId: milk.id,
      foodItemName: "Milk",
    });
    expect(recent[1].readAt).not.toBeNull();
    expect(await getRecentNotifications(user.id, 0)).toEqual([]);
  });
});

describe("marking reminders read (AC-19)", () => {
  it("marks one read, lowers the unread count, and keeps the first read time", async () => {
    const user = await createTestUser();
    const milk = await createTestItem(user.id);
    const first = await addReminder(user.id, milk.id, "D1");
    await addReminder(user.id, milk.id, "D0");

    const result = await markNotificationRead(user.id, first.id);
    expect(result.id).toBe(first.id);
    expect(await getUnreadCount(user.id)).toBe(1);

    const again = await markNotificationRead(user.id, first.id);
    expect(again.readAt).toBe(result.readAt);
  });

  it("marks all of this user's reminders read, and nobody else's", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const ashasItem = await createTestItem(asha.id);
    const ravisItem = await createTestItem(ravi.id);
    await addReminder(asha.id, ashasItem.id, "D1");
    await addReminder(asha.id, ashasItem.id, "D0");
    await addReminder(ravi.id, ravisItem.id, "D1");

    expect(await markAllNotificationsRead(asha.id)).toBe(2);
    expect(await getUnreadCount(asha.id)).toBe(0);
    expect(await getUnreadCount(ravi.id)).toBe(1);
    expect(await markAllNotificationsRead(asha.id)).toBe(0);
  });
});

describe("another user's reminder is 'not found' (AC-20)", () => {
  it("cannot be marked read or seen by someone else", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const item = await createTestItem(asha.id, { name: "Asha's milk" });
    const reminder = await addReminder(asha.id, item.id, "D1");

    const error = await rejection(markNotificationRead(ravi.id, reminder.id));
    expect(error.status).toBe(404);
    expect(error.code).toBe("NOT_FOUND");
    expect((await db.notification.findUniqueOrThrow({ where: { id: reminder.id } })).readAt).toBeNull();

    expect(await listNotifications(ravi.id)).toEqual([]);
    expect(await getRecentNotifications(ravi.id, 10)).toEqual([]);
    expect(await getUnreadCount(ravi.id)).toBe(0);
    expect((await rejection(markNotificationRead(asha.id, "no-such-id"))).status).toBe(404);
  });
});
