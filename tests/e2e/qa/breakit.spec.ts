import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// QA: the "break it" list from the brief. Each test tries something a
// faculty member might try and checks the app answers with a clear 4xx
// (never a 500, never a crash page) and never changes data it should not.

const PASSWORD = "a-good-password";
const stamp = Date.now();

const day = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const validItem = (over: Record<string, unknown> = {}) => ({
  name: "Yoghurt",
  category: "DAIRY",
  quantity: 2,
  unit: "pack",
  purchaseDate: day(-1),
  expiryDate: day(5),
  storageLocation: "REFRIGERATOR",
  priceInr: 80,
  ...over,
});

async function signIn(page: Page, email: string) {
  const response = await page.request.post("/api/auth/login", { data: { email, password: PASSWORD } });
  expect(response.status()).toBe(200);
}

async function register(playwright: { request: { newContext: (o: { baseURL: string }) => Promise<APIRequestContext> } }, baseURL: string, label: string) {
  const email = `qa-break-${label}-${stamp}@test.local`;
  const api = await playwright.request.newContext({ baseURL });
  expect((await api.post("/api/auth/register", { data: { name: `Break ${label}`, email, password: PASSWORD } })).status()).toBe(201);
  await api.dispose();
  return email;
}

let a = "";
let b = "";
test.beforeAll(async ({ playwright }, testInfo) => {
  const baseURL = testInfo.project.use.baseURL as string;
  a = await register(playwright, baseURL, "a");
  b = await register(playwright, baseURL, "b");
});

test("bad food input is refused with 400, never a 500 (AC-12)", async ({ page }) => {
  await signIn(page, a);
  const bad: Array<[string, Record<string, unknown>]> = [
    ["empty name", { name: "" }],
    ["whitespace name", { name: "    " }],
    ["negative quantity", { quantity: -3 }],
    ["zero quantity", { quantity: 0 }],
    ["huge quantity", { quantity: 1e15 }],
    ["quantity as text", { quantity: "lots" }],
    ["negative price", { priceInr: -1 }],
    ["huge price", { priceInr: 1e18 }],
    ["expiry before purchase", { purchaseDate: day(3), expiryDate: day(1) }],
    ["unknown category", { category: "CANDY" }],
    ["unknown storage", { storageLocation: "ATTIC" }],
    ["impossible date", { expiryDate: "2026-02-31" }],
    ["very long name", { name: "x".repeat(5000) }],
  ];
  for (const [label, over] of bad) {
    const response = await page.request.post("/api/food", { data: validItem(over) });
    expect(response.status(), label).toBe(400);
    expect(JSON.stringify(await response.json()), label).not.toMatch(/prisma|stack|at \w+ \(/i);
  }
  const garbage = await page.request.post("/api/food", { headers: { "content-type": "application/json" }, data: "{not json" });
  expect(garbage.status()).toBeLessThan(500);
  const empty = await page.request.post("/api/food", { data: {} });
  expect(empty.status()).toBe(400);
});

test("eating or wasting more than there is, or a bad quantity, is refused and stock is unchanged (AC-16, AC-17)", async ({ page }) => {
  await signIn(page, a);
  const created = await page.request.post("/api/food", { data: validItem({ name: "Cheese", quantity: 2 }) });
  const id = (await created.json()).data.item.id as string;
  for (const [label, body] of [
    ["too much", { foodItemId: id, quantity: 3, date: day(0) }],
    ["negative", { foodItemId: id, quantity: -1, date: day(0) }],
    ["zero", { foodItemId: id, quantity: 0, date: day(0) }],
    ["no item", { quantity: 1, date: day(0) }],
    ["bad date", { foodItemId: id, quantity: 1, date: "tomorrow" }],
  ] as const) {
    const response = await page.request.post("/api/consumption", { data: body });
    expect(response.status(), label).toBe(400);
  }
  const waste = await page.request.post("/api/waste", { data: { foodItemId: id, quantity: 5, date: day(0), reason: "EXPIRED" } });
  expect(waste.status()).toBe(400);
  const badReason = await page.request.post("/api/waste", { data: { foodItemId: id, quantity: 1, date: day(0), reason: "BORED" } });
  expect(badReason.status()).toBe(400);
  const after = await (await page.request.get(`/api/food/${id}`)).json();
  expect(after.data.item.quantity).toBe(2);
});

test("a double-clicked Add button creates one item, not two", async ({ page }) => {
  await signIn(page, a);
  await page.goto("/inventory/new");
  await page.getByLabel("Name").fill("Doubleclick Dal");
  await page.getByLabel("Category").click();
  await page.getByRole("option", { name: "Grains" }).or(page.getByRole("option").first()).first().click();
  await page.getByLabel("Expiry date").fill(day(30));
  await page.getByRole("button", { name: "Add to inventory" }).dblclick();
  await expect(page).toHaveURL(/\/inventory$/);
  const list = await (await page.request.get("/api/food")).json();
  const count = (list.data.items as Array<{ name: string }>).filter((item) => item.name === "Doubleclick Dal").length;
  expect(count).toBe(1);
});

test("a double-clicked 'Record as eaten' records once", async ({ page }) => {
  await signIn(page, a);
  const created = await page.request.post("/api/food", { data: validItem({ name: "Doubleclick Ghee", quantity: 4 }) });
  const id = (await created.json()).data.item.id as string;
  await page.goto(`/inventory/${id}`);
  await page.getByRole("button", { name: "I ate this" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Quantity/).fill("1");
  await dialog.getByRole("button", { name: "Record as eaten" }).dblclick();
  await page.waitForTimeout(1000);
  const after = await (await page.request.get(`/api/food/${id}`)).json();
  expect(after.data.item.quantity).toBe(3);
});

test("another account cannot read or change my item, shopping row or notification (AC-20, AC-28)", async ({ page, browser, baseURL }) => {
  await signIn(page, a);
  const item = (await (await page.request.post("/api/food", { data: validItem({ name: "Private Pickle", expiryDate: day(0) }) })).json()).data.item.id as string;
  const shop = (await (await page.request.post("/api/shopping", { data: { name: "Private Salt", quantity: 1, unit: "pack" } })).json()).data;
  const shopId = (shop.item ?? shop).id as string;
  await page.request.get("/api/notifications"); // creates the reminder
  const notes = (await (await page.request.get("/api/notifications")).json()).data.notifications as Array<{ id: string }>;
  expect(notes.length).toBeGreaterThan(0);

  const other = await browser.newContext({ baseURL });
  const stranger = other.request;
  expect((await stranger.post("/api/auth/login", { data: { email: b, password: PASSWORD } })).status()).toBe(200);
  expect((await stranger.get(`/api/food/${item}`)).status()).toBe(404);
  expect((await stranger.patch(`/api/food/${item}`, { data: validItem({ name: "Hacked" }) })).status()).toBe(404);
  expect((await stranger.delete(`/api/food/${item}`)).status()).toBe(404);
  expect((await stranger.post("/api/consumption", { data: { foodItemId: item, quantity: 1, date: day(0) } })).status()).toBe(404);
  expect((await stranger.post("/api/waste", { data: { foodItemId: item, quantity: 1, date: day(0), reason: "EXPIRED" } })).status()).toBe(404);
  expect((await stranger.patch(`/api/shopping/${shopId}`, { data: { quantity: 99 } })).status()).toBe(404);
  expect((await stranger.delete(`/api/shopping/${shopId}`)).status()).toBe(404);
  expect((await stranger.patch(`/api/notifications/${notes[0].id}`, { data: {} })).status()).toBe(404);
  const theirPage = await other.newPage();
  await theirPage.goto(`/inventory/${item}`);
  await expect(theirPage.getByText("Nothing on this shelf")).toBeVisible();
  await expect(theirPage.locator("body")).not.toContainText("Private Pickle");
  const theirList = await (await stranger.get("/api/food")).json();
  expect(JSON.stringify(theirList)).not.toContain("Private Pickle");
  await other.close();

  const mine = await (await page.request.get(`/api/food/${item}`)).json();
  expect(mine.data.item.name).toBe("Private Pickle");
});

test("a write that claims to come from another website is refused", async ({ page }) => {
  await signIn(page, a);
  const response = await page.request.post("/api/food", { headers: { origin: "https://evil.example" }, data: validItem({ name: "CSRF" }) });
  expect(response.status()).toBe(403);
});

test("a name made of HTML is shown as plain text, not run", async ({ page }) => {
  await signIn(page, a);
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  const name = `<img src=x onerror=alert(1)>${stamp}`;
  const created = await page.request.post("/api/food", { data: validItem({ name }) });
  expect(created.status()).toBe(201);
  for (const path of ["/inventory", "/dashboard", "/notifications"]) {
    await page.goto(path);
    await page.waitForTimeout(300);
  }
  expect(dialogs).toEqual([]);
  await page.goto("/inventory");
  await expect(page.getByRole("main").getByText(`<img src=x onerror=alert(1)>${stamp}`).first()).toBeVisible();
});

test("empty forms show messages instead of failing (login, register, shopping)", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("alert").first()).toBeVisible();

  await page.goto("/register");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("alert").first()).toBeVisible();

  const wrong = await page.request.post("/api/auth/login", { data: { email: a, password: "wrong-password" } });
  expect([400, 401]).toContain(wrong.status());
  const unknown = await page.request.post("/api/auth/login", { data: { email: "nobody@test.local", password: "wrong-password" } });
  expect(unknown.status()).toBe(wrong.status());
  // The two failures must not reveal whether the email exists.
  expect(await wrong.json()).toEqual(await unknown.json());

  await signIn(page, a);
  await page.goto("/shopping");
  await page.getByRole("button", { name: "Add to list" }).click();
  await expect(page.getByRole("main").getByRole("alert").first()).toBeVisible();
});

test("unknown ids and paths give a not-found page, not a crash", async ({ page }) => {
  await signIn(page, a);
  for (const path of ["/inventory/nope", "/rescue/nope", "/no-such-page"]) {
    await page.goto(path);
    await expect(page.getByText("Nothing on this shelf"), path).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/stack|prisma|Unhandled/i);
  }
  // Known low finding: the item and recipe pages answer HTTP 200 (not 404) for an unknown id,
  // because the page streams its loading shell first. The visible message is right.
  const soft = await page.goto("/inventory/nope");
  test.info().annotations.push({ type: "finding", description: `GET /inventory/nope status ${soft?.status()} (expected 404)` });
  expect((await page.request.get("/api/food/nope")).status()).toBe(404);
});
