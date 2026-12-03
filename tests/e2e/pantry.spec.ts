import { join } from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Browser tests for the pantry: the inventory list, one item's page, the
// add/edit form, and the rule that one account never sees another's items.
//
// Three accounts are registered for this file, once:
//   owner   owns the items most tests list, open, edit, eat and delete
//   cook    starts empty and walks the demo (add, reminder, eat); in the
//           last test it is "the other account" that must not reach the
//           owner's records
//   reader  only reads its reminders on a phone-sized screen
//
// Two tests need an account nobody has used yet. The list test checks the
// exact list, so it must stay the FIRST test that uses `owner`. The demo
// test checks exact reminder counts, so it must stay the first that uses
// `cook`. Tests run in the order they are written, one at a time.
//
// Test data is created through the app's own API (the same routes the forms
// call), signed in as that account.

const PASSWORD = "a-good-password";
const stamp = Date.now();
const accounts = {
  owner: `pantry-owner-${stamp}@test.local`,
  cook: `pantry-cook-${stamp}@test.local`,
  reader: `pantry-reader-${stamp}@test.local`,
};

/** A calendar date `days` from today, as YYYY-MM-DD (local time, like the app). */
function day(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

test.beforeAll(async ({ playwright }, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  for (const [name, email] of Object.entries(accounts)) {
    // A new context each time: registering signs that context in.
    const api = await playwright.request.newContext({ baseURL });
    const response = await api.post("/api/auth/register", { data: { name: `Pantry ${name}`, email, password: PASSWORD } });
    expect(response.status()).toBe(201);
    await api.dispose();
  }
});

/** Sign the page's browser in. The session cookie lands in the page's context. */
async function signIn(page: Page, email: string) {
  const response = await page.request.post("/api/auth/login", { data: { email, password: PASSWORD } });
  expect(response.status()).toBe(200);
}

type NewItem = { name: string; category: string; expiresIn: number; boughtAgo?: number; notes?: string };

/** Add an item through POST /api/food and return its id. */
async function addItem(request: APIRequestContext, item: NewItem): Promise<string> {
  const response = await request.post("/api/food", {
    data: {
      name: item.name,
      category: item.category,
      quantity: 2,
      unit: "pack",
      purchaseDate: day(-(item.boughtAgo ?? 0)),
      expiryDate: day(item.expiresIn),
      storageLocation: "REFRIGERATOR",
      priceInr: 80,
      notes: item.notes,
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).data.item.id;
}

/** Save a desktop and a phone screenshot of the current page for the review. */
async function shots(page: Page, name: string) {
  const file = (size: string) => join("test-results", "shots", `${name}-${size}.png`);
  await page.screenshot({ path: file("desktop"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: file("phone"), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
}

test("inventory list: search, category, freshness and sort change the list (AC-13, AC-15)", async ({ page }) => {
  await signIn(page, accounts.owner);
  await addItem(page.request, { name: "Milk", category: "DAIRY", expiresIn: 1 });
  await addItem(page.request, { name: "Paneer", category: "DAIRY", expiresIn: 5 });
  await addItem(page.request, { name: "Basmati rice", category: "GRAINS", expiresIn: 90 });
  await addItem(page.request, { name: "Old bread", category: "GRAINS", expiresIn: -1, boughtAgo: 5 });

  await page.goto("/inventory");
  const main = page.getByRole("main");
  const tiles = main.getByRole("list", { name: "Food items" }).getByRole("listitem");
  const freshness = main.getByRole("navigation", { name: "Filter by freshness" });

  // Soonest expiry first, each with its freshness label.
  await expect(tiles).toHaveText([/Expired.*Old bread/, /Urgent.*Milk/, /Use Soon.*Paneer/, /Fresh.*Basmati rice/]);
  await expect(main.getByText(/not a food safety guarantee/)).toBeVisible();
  await expect(freshness.getByRole("link", { name: /^All/ })).toHaveText(/4/);

  // Sort the other way, and back.
  await main.getByRole("link", { name: "Soonest first" }).click();
  await expect(page).toHaveURL(/sort=expiry-desc/);
  await expect(tiles).toHaveText([/Basmati rice/, /Paneer/, /Milk/, /Old bread/]);
  await main.getByRole("link", { name: "Latest first" }).click();
  await expect(tiles).toHaveText([/Old bread/, /Milk/, /Paneer/, /Basmati rice/]);

  // Search by part of the name, in any letter case. The filter is in the
  // address, so it survives a refresh.
  await main.getByLabel("Search by name").fill("RICE");
  await main.getByLabel("Search by name").press("Enter");
  await expect(page).toHaveURL(/search=RICE/);
  await expect(tiles).toHaveText([/Basmati rice/]);
  await page.reload();
  await expect(tiles).toHaveText([/Basmati rice/]);
  await expect(main.getByLabel("Search by name")).toHaveValue("RICE");
  await main.getByRole("link", { name: "Clear search" }).click();
  await expect(tiles).toHaveCount(4);

  // Filter by category.
  await main.getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: "Dairy" }).click();
  await expect(page).toHaveURL(/category=DAIRY/);
  await expect(tiles).toHaveText([/Milk/, /Paneer/]);

  // Filter by freshness on top of the category.
  await freshness.getByRole("link", { name: /^Urgent/ }).click();
  await expect(page).toHaveURL(/freshness=URGENT/);
  await expect(tiles).toHaveText([/Milk/]);
  await freshness.getByRole("link", { name: /^Expired/ }).click();
  await expect(main.getByText("Nothing matches")).toBeVisible();

  // Clear everything.
  await main.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(tiles).toHaveCount(4);
  await freshness.getByRole("link", { name: /^Expired/ }).click();
  await expect(tiles).toHaveText([/Old bread/]);
});

test("the add form shows one message under each wrong field (AC-12)", async ({ page }) => {
  await signIn(page, accounts.owner);
  await page.goto("/inventory/new");
  await page.getByLabel("Quantity").fill("-1");
  await page.getByLabel("Purchase date").fill(day(0));
  await page.getByLabel("Expiry date").fill(day(-1));
  await page.getByLabel("Estimated price (₹)").fill("-5");
  await page.getByRole("button", { name: "Add to inventory" }).click();

  const alerts = page.getByRole("main").getByRole("alert");
  await expect(alerts.filter({ hasText: "Enter a name" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Choose a category" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Quantity must be more than 0" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Price cannot be negative" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Expiry date cannot be before the purchase date" })).toBeVisible();
  await expect(page).toHaveURL(/\/inventory\/new$/);
  await shots(page, "add-food-errors");
});

test("item page: all fields and history, edit saves, delete asks first (AC-14, AC-15)", async ({ page }) => {
  await signIn(page, accounts.owner);
  await addItem(page.request, { name: "Curd", category: "DAIRY", expiresIn: 2, boughtAgo: 1, notes: "Top shelf" });

  // Open it from the list.
  await page.goto("/inventory");
  const main = page.getByRole("main");
  await main.getByRole("link", { name: /Curd/ }).click();
  await expect(page).toHaveURL(/\/inventory\/[a-z0-9]+$/);
  const itemUrl = page.url();

  await expect(main.getByRole("heading", { name: "Curd", level: 1 })).toBeVisible();
  await expect(main.getByText("Urgent", { exact: true })).toBeVisible();
  await expect(main.getByText("2 pack", { exact: true }).first()).toBeVisible();
  for (const text of ["Dairy", "Refrigerator", "₹80", "Top shelf", "2 days left"]) {
    await expect(main.getByText(text).first()).toBeVisible();
  }
  await expect(main.getByText("No history yet")).toBeVisible();
  await expect(main.getByText(/not a food safety guarantee/)).toBeVisible();
  await shots(page, "item-detail");

  // Edit: the form opens filled in, and saving returns to the item.
  await main.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await expect(page.getByLabel("Name")).toHaveValue("Curd");
  await expect(page.getByLabel("Quantity")).toHaveValue("2");
  await shots(page, "item-edit");
  await page.getByLabel("Name").fill("Greek curd");
  await page.getByLabel("Quantity").fill("3");
  await page.getByLabel("Expiry date").fill(day(10));
  await page.getByLabel("Notes").fill("Bottom shelf");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page).toHaveURL(itemUrl);
  await expect(main.getByRole("heading", { name: "Greek curd", level: 1 })).toBeVisible();
  await expect(main.getByText("Fresh", { exact: true })).toBeVisible();
  await expect(main.getByText("3 pack", { exact: true }).first()).toBeVisible();
  await expect(main.getByText("Bottom shelf")).toBeVisible();

  // Delete asks first; "Keep it" changes nothing.
  await main.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Delete Greek curd?")).toBeVisible();
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(dialog).toBeHidden();
  await expect(main.getByRole("heading", { name: "Greek curd" })).toBeVisible();

  // Confirming removes it from the inventory, and its page is gone.
  await main.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole("main").getByText("Greek curd")).toHaveCount(0);
  await page.goto(itemUrl);
  await expect(page.getByRole("heading", { name: "Nothing on this shelf" })).toBeVisible();
});

test("eating and wasting: stock goes down, too much is refused, zero means Finished (AC-16, AC-17)", async ({
  page,
}) => {
  await signIn(page, accounts.owner);
  const id = await addItem(page.request, { name: "Lassi", category: "BEVERAGES", expiresIn: 1, boughtAgo: 1 });
  await page.goto(`/inventory/${id}`);
  const main = page.getByRole("main");
  const stock = main.getByRole("region", { name: "Stock" });
  const dialog = page.getByRole("dialog");
  await expect(stock.getByText("2 pack", { exact: true })).toBeVisible();

  // More than is left is refused, with the message under the quantity.
  await stock.getByRole("button", { name: "I ate this" }).click();
  await expect(dialog.getByRole("heading", { name: "You ate some Lassi" })).toBeVisible();
  await expect(dialog.getByLabel("Quantity (pack)")).toHaveValue("2");
  await dialog.getByLabel("Quantity (pack)").fill("5");
  await dialog.getByRole("button", { name: "Record as eaten" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Only 2 pack left");
  await shots(page, "record-eaten-error");

  // Eating some takes it off the stock and adds a history line.
  await dialog.getByLabel("Quantity (pack)").fill("0.5");
  await dialog.getByRole("button", { name: "Record as eaten" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Ate 0.5 pack of Lassi.")).toBeVisible();
  await expect(stock.getByText("1.5 pack", { exact: true })).toBeVisible();
  await expect(main.getByText("Ate 0.5 pack", { exact: true })).toBeVisible();
  await expect(main.getByText(/Rescued/)).toBeVisible();

  // Wasting needs a reason, then follows the same stock rule.
  await stock.getByRole("button", { name: "I wasted this" }).click();
  await dialog.getByLabel("Quantity (pack)").fill("0.5");
  await dialog.getByRole("button", { name: "Record as wasted" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose a reason");
  await dialog.getByLabel("Reason").click();
  await page.getByRole("option", { name: "Spoiled" }).click();
  await dialog.getByLabel("Note").fill("Left out overnight");
  await shots(page, "record-wasted");
  await dialog.getByRole("button", { name: "Record as wasted" }).click();
  await expect(dialog).toBeHidden();
  await expect(stock.getByText("1 pack", { exact: true })).toBeVisible();
  await expect(main.getByText("Wasted 0.5 pack", { exact: true })).toBeVisible();
  await expect(main.getByText(/Reason: Spoiled/)).toBeVisible();
  await expect(main.getByText("“Left out overnight”")).toBeVisible();
  await shots(page, "item-detail-history");

  // Eating the rest finishes the item: no more buttons, history still there.
  await stock.getByRole("button", { name: "I ate this" }).click();
  await expect(dialog.getByLabel("Quantity (pack)")).toHaveValue("1");
  await dialog.getByRole("button", { name: "Record as eaten" }).click();
  await expect(stock.getByText("Nothing left")).toBeVisible();
  await expect(stock.getByText("Finished", { exact: true })).toBeVisible();
  await expect(stock.getByRole("button", { name: "I ate this" })).toHaveCount(0);
  await expect(main.getByText("Ate 1 pack", { exact: true })).toBeVisible();
  await shots(page, "item-detail-finished");

  // It has left the kitchen list and sits in the Finished view, history intact.
  await page.goto("/inventory");
  await expect(main.getByRole("link", { name: /Lassi/ })).toHaveCount(0);
  await main.getByRole("navigation", { name: "Inventory view" }).getByRole("link", { name: "Finished" }).click();
  await expect(page).toHaveURL(/status=FINISHED/);
  await shots(page, "inventory-finished");
  await main.getByRole("link", { name: /Lassi/ }).click();
  await expect(main.getByText(/^(Ate|Wasted) /)).toHaveCount(3);

  // The API refuses to take anything from a finished item.
  const again = await page.request.post("/api/consumption", { data: { foodItemId: id, quantity: 1, date: day(0) } });
  expect(again.status()).toBe(400);
  expect((await again.json()).error.fields.quantity).toBe("This item is already finished");
});

test("add milk expiring tomorrow, see it Urgent, get the reminder, eat some, stock drops (AC-18, AC-19)", async ({
  page,
}) => {
  await signIn(page, accounts.cook);
  const main = page.getByRole("main");
  // The unread badge on the Notifications link in the sidebar.
  const badge = (count: number) => page.getByLabel(`${count} unread`, { exact: true });

  // A new account has no reminders.
  await page.goto("/notifications");
  await expect(main.getByText("No reminders yet")).toBeVisible();
  await shots(page, "notifications-empty");

  // Demo step 3: add milk with an expiry date of tomorrow, through the form.
  await page.goto("/inventory/new");
  await page.getByLabel("Name").fill("Milk");
  await page.getByLabel("Category").click();
  await page.getByRole("option", { name: "Dairy" }).click();
  await page.getByLabel("Quantity").fill("2");
  await page.getByLabel("Unit").click();
  await page.getByRole("option", { name: /^L / }).click();
  await page.getByLabel("Expiry date").fill(day(1));
  await page.getByLabel("Estimated price (₹)").fill("132");
  await page.getByRole("button", { name: "Add to inventory" }).click();

  // Step 4: it is marked Urgent.
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(main.getByRole("link", { name: /Urgent.*Milk.*2 L · Expires tomorrow/ })).toBeVisible();

  // Step 5: the reminder exists, and the badge in the shell shows it.
  await expect(badge(1)).toBeVisible();
  await page.getByRole("link", { name: /^Notifications/ }).first().click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(main.getByText("You have 1 unread reminder.", { exact: false })).toBeVisible();
  // exact: "Read reminders" is also part of the name "Unread reminders".
  const unread = main.getByRole("list", { name: "Unread reminders", exact: true }).getByRole("listitem");
  const read = main.getByRole("list", { name: "Read reminders", exact: true }).getByRole("listitem");
  await expect(unread).toHaveText([/Milk: expiring tomorrow.*Plan a meal for today or tomorrow/]);

  // A second item that expires today gets its own reminder on the next load.
  await addItem(page.request, { name: "Curd", category: "DAIRY", expiresIn: 0, boughtAgo: 2 });
  await page.reload();
  await expect(unread).toHaveCount(2);
  await expect(main.getByText(/Curd: expiring today/)).toBeVisible();
  await expect(badge(2)).toBeVisible();
  // Loading again creates no duplicates.
  await page.reload();
  await expect(unread).toHaveCount(2);
  await shots(page, "notifications-unread");

  // Mark one read: it moves to "Earlier" and the badge drops.
  await main.getByRole("button", { name: "Mark as read: Milk: expiring tomorrow" }).click();
  await expect(unread).toHaveText([/Curd: expiring today/]);
  await expect(read).toHaveText([/Milk: expiring tomorrow/]);
  await expect(badge(1)).toBeVisible();
  await shots(page, "notifications-mixed");

  // Mark all read: nothing unread is left and the badge is gone.
  await main.getByRole("button", { name: "Mark all as read" }).click();
  await expect(main.getByText(/Nothing new/)).toBeVisible();
  await expect(read).toHaveCount(2);
  await expect(main.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
  await expect(page.getByLabel(/^\d+ unread$/)).toHaveCount(0);
  const listed = await (await page.request.get("/api/notifications")).json();
  expect(listed.data.unreadCount).toBe(0);
  expect(listed.data.notifications).toHaveLength(2);

  // Each reminder links to its item. Steps 8 and 9: eat some, the quantity drops.
  await main.getByRole("link", { name: "Milk: expiring tomorrow" }).click();
  await expect(page).toHaveURL(/\/inventory\/[a-z0-9]+$/);
  await expect(main.getByRole("heading", { name: "Milk", level: 1 })).toBeVisible();
  const stock = main.getByRole("region", { name: "Stock" });
  await stock.getByRole("button", { name: "I ate this" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Quantity (L)").fill("0.5");
  await dialog.getByRole("button", { name: "Record as eaten" }).click();
  await expect(stock.getByText("1.5 L", { exact: true })).toBeVisible();
  await page.goto("/inventory");
  await expect(main.getByRole("link", { name: /Milk.*1\.5 L · Expires tomorrow/ })).toBeVisible();
});

test("on a phone a reminder title wraps instead of being cut off, and a long name never scrolls the page sideways", async ({
  page,
}) => {
  await signIn(page, accounts.reader);
  const longName = "Verylongnamewithoutspaces".repeat(3); // 75 letters, no place to break
  await addItem(page.request, { name: "Tomatoes", category: "VEGETABLES", expiresIn: 6 });
  await addItem(page.request, { name: longName, category: "OTHER", expiresIn: 1 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/notifications");
  const main = page.getByRole("main");

  // The whole title is shown: nothing is hidden beyond its box.
  const title = main.getByText("Tomatoes: expiring within a week", { exact: true });
  await expect(title).toBeVisible();
  const cutOff = await title.evaluate(
    (element) => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1,
  );
  expect(cutOff).toBe(false);

  // The long name is there, and the page is still exactly as wide as the screen.
  await expect(main.getByRole("link", { name: new RegExp(`^${longName}`) })).toBeVisible();
  const scrollsSideways = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(scrollsSideways).toBe(false);
  await page.screenshot({ path: join("test-results", "shots", "notifications-titles-phone.png"), fullPage: true });
});

test("another account gets 'not found' for an item, on pages and in the API (AC-20)", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, accounts.owner);
  const id = await addItem(page.request, { name: "Owner's ghee", category: "DAIRY", expiresIn: 30 });

  // A second, separate browser: its own cookies, so its own account.
  const strangerContext = await browser.newContext({ baseURL });
  const stranger = await strangerContext.newPage();
  await signIn(stranger, accounts.cook);

  for (const path of [`/inventory/${id}`, `/inventory/${id}/edit`]) {
    await stranger.goto(path);
    await expect(stranger.getByRole("heading", { name: "Nothing on this shelf" })).toBeVisible();
    await expect(stranger.getByText("Owner's ghee")).toHaveCount(0);
  }

  const body = {
    name: "Taken",
    category: "DAIRY",
    unit: "pack",
    purchaseDate: day(0),
    expiryDate: day(3),
    storageLocation: "PANTRY",
    priceInr: 1,
  };
  const attempts = [
    await stranger.request.get(`/api/food/${id}`),
    await stranger.request.patch(`/api/food/${id}`, { data: body }),
    await stranger.request.delete(`/api/food/${id}`),
    await stranger.request.post("/api/consumption", { data: { foodItemId: id, quantity: 1, date: day(0) } }),
    await stranger.request.post("/api/waste", {
      data: { foodItemId: id, quantity: 1, date: day(0), reason: "OTHER" },
    }),
  ];
  for (const response of attempts) {
    expect(response.status()).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  }
  const strangerItems = (await (await stranger.request.get("/api/food")).json()).data.items;
  expect(strangerItems.map((entry: { id: string }) => entry.id)).not.toContain(id);

  // An id that could not be a real one gets the same answer: 404 from the
  // API (not a 400 or a 500) and the not-found screen on the pages.
  const badId = "x".repeat(200);
  const badAttempts = [
    await stranger.request.get(`/api/food/${badId}`),
    await stranger.request.patch(`/api/food/${badId}`, { data: body }),
    await stranger.request.delete(`/api/food/${badId}`),
    await stranger.request.patch(`/api/notifications/${badId}`),
  ];
  for (const response of badAttempts) {
    expect(response.status()).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  }
  for (const path of [`/inventory/${badId}`, `/inventory/${badId}/edit`]) {
    await stranger.goto(path);
    await expect(stranger.getByRole("heading", { name: "Nothing on this shelf" })).toBeVisible();
  }

  // The same for a reminder: the owner has one, the stranger cannot touch or see it.
  await addItem(page.request, { name: "Owner's kheer", category: "DAIRY", expiresIn: 1 });
  const owned = (await (await page.request.get("/api/notifications")).json()).data.notifications;
  const reminder = owned.find((entry: { title: string }) => entry.title === "Owner's kheer: expiring tomorrow");
  expect(reminder).toBeTruthy();
  const markRead = await stranger.request.patch(`/api/notifications/${reminder.id}`);
  expect(markRead.status()).toBe(404);
  expect((await markRead.json()).error.code).toBe("NOT_FOUND");
  // "Mark all as read" by the other account must not reach the owner's reminder.
  await stranger.request.post("/api/notifications/read-all");
  const strangerReminders = (await (await stranger.request.get("/api/notifications")).json()).data.notifications;
  expect(strangerReminders.map((entry: { id: string }) => entry.id)).not.toContain(reminder.id);
  await stranger.goto("/notifications");
  await expect(stranger.getByText("Owner's kheer")).toHaveCount(0);
  await strangerContext.close();

  const stillUnread = (await (await page.request.get("/api/notifications")).json()).data.notifications;
  expect(stillUnread.find((entry: { id: string }) => entry.id === reminder.id).readAt).toBeNull();

  // The owner still has it, unchanged.
  await page.goto(`/inventory/${id}`);
  await expect(page.getByRole("heading", { name: "Owner's ghee", level: 1 })).toBeVisible();
});
