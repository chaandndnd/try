import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

// Browser tests for the insights pages: Dashboard, Eco Points, Analytics and
// Profile (demo steps 2, 10, 11 and 12; AC-29, AC-30, AC-36).
//
// Three accounts are registered for this file:
//   the new account     starts empty; the first group of tests walks it, in
//                       order, from empty pages to its first rescue
//   the history account gets eight weeks of eaten and wasted records written
//                       straight into the e2e database (the fixture at the
//                       bottom of this file, following the field rules in
//                       context/contracts.md section 5)
//   the profile account is renamed and has its password changed
//
// The tests also save desktop and phone screenshots of every insights page
// to test-results/shots/.

const PASSWORD = "a-good-password";
const SHOTS = join(__dirname, "..", "..", "test-results", "shots");

/** A calendar date `days` from today, as YYYY-MM-DD (local time, like the app). */
function day(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const inr = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(amount));

const newEmail = () => `insights-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;

type Cookies = Awaited<ReturnType<BrowserContext["cookies"]>>;

/**
 * Register an account through the API and return its session cookie.
 * Tests put that cookie into their own page instead of logging in again.
 */
async function registerAccount(browser: Browser, baseURL: string, name: string, email: string): Promise<Cookies> {
  const context = await browser.newContext({ baseURL });
  const response = await context.request.post("/api/auth/register", { data: { name, email, password: PASSWORD } });
  expect(response.status()).toBe(201);
  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

/** The big number on one of the Dashboard's stat cards, found by the card's label. */
function stat(page: Page, label: string) {
  return page
    .getByTestId("dashboard-stats")
    .locator(":scope > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("p.font-heading");
}

/**
 * Save a full-page screenshot of `path` at desktop and phone size, signed in
 * as whoever `signedIn` is signed in as (its session cookie is copied).
 * Scrolls down first so lazily loaded photos are in the picture.
 */
async function saveShots(browser: Browser, baseURL: string, signedIn: Page, path: string, name: string) {
  const views = [
    { view: "desktop", options: { viewport: { width: 1440, height: 900 } } },
    { view: "phone", options: { ...devices["iPhone 15"] } },
  ];
  const storageState = await signedIn.context().storageState();
  for (const { view, options } of views) {
    const context = await browser.newContext({ ...options, baseURL, storageState });
    const page = await context.newPage();
    await page.goto(path, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SHOTS, `${name}-${view}.png`), fullPage: true });
    await context.close();
  }
}

// One new account, walked in order from empty pages to its first rescue.
// The tests in this group run one after another and share the account.
test.describe("a new account", () => {
  test.describe.configure({ mode: "serial" });

  let session: Cookies; // the new account's session cookie
  let milkId: string; // set when the milk is added

  test.beforeAll(async ({ browser }, testInfo) => {
    session = await registerAccount(browser, testInfo.project.use.baseURL!, "Asha Sharma", newEmail());
  });

  test.beforeEach(async ({ page }) => {
    await page.context().addCookies(session);
  });

  test("starts with zeros and an empty state in every section", async ({ page, browser, baseURL }) => {
    // Demo step 2: open the dashboard.
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Hello, Asha" })).toBeVisible();
    for (const label of ["Total food items", "Expiring soon", "Expired", "Food consumed", "Eco points"]) {
      await expect(stat(page, label)).toHaveText("0");
    }
    await expect(stat(page, "Estimated money saved")).toHaveText(inr(0));
    const main = page.getByRole("main");
    await expect(main.getByText("Not enough activity yet")).toBeVisible();
    for (const emptyTitle of [
      "Nothing to use up yet",
      "Nothing due in the next 14 days",
      "No new reminders",
      "No recipe ideas yet",
      "No history yet",
      "Nothing recorded yet",
    ]) {
      await expect(main.getByRole("heading", { name: emptyTitle })).toBeVisible();
    }
    await saveShots(browser, baseURL!, page, "/dashboard", "dashboard-new-account");

    // Eco Points and Analytics are empty too: no points, no score, five
    // locked achievements, seven empty charts.
    await page.goto("/eco");
    await expect(main.getByTestId("eco-points-total")).toHaveText("0");
    await expect(main.getByText("Not enough activity yet")).toBeVisible();
    await expect(main.getByRole("heading", { name: "No points yet" })).toBeVisible();
    await expect(main.locator("[data-testid^='achievement-']")).toHaveCount(5);
    await expect(main.getByText("Not unlocked yet")).toHaveCount(5);
    await saveShots(browser, baseURL!, page, "/eco", "eco-new-account");
    await page.goto("/analytics");
    await expect(main.locator("[data-has-data='false']")).toHaveCount(7);
    await saveShots(browser, baseURL!, page, "/analytics", "analytics-new-account");
  });

  test("adding milk that expires tomorrow updates the dashboard", async ({ page }) => {
    // Through the same API the add-food form uses.
    const created = await page.request.post("/api/food", {
      data: {
        name: "Milk",
        category: "DAIRY",
        quantity: 1,
        unit: "L",
        purchaseDate: day(0),
        expiryDate: day(1),
        storageLocation: "REFRIGERATOR",
        priceInr: 66,
      },
    });
    expect(created.status()).toBe(201);
    milkId = (await created.json()).data.item.id as string;

    await page.goto("/dashboard");
    const main = page.getByRole("main");
    await expect(stat(page, "Total food items")).toHaveText("1");
    await expect(stat(page, "Expiring soon")).toHaveText("1");
    await expect(stat(page, "Expired")).toHaveText("0");
    await expect(stat(page, "Eco points")).toHaveText("5"); // +5 for adding an item

    // The Quick Add button, "Use these first" and the activity list all work.
    await expect(main.getByRole("link", { name: /quick add food/i })).toHaveAttribute("href", "/inventory/new");
    const useFirst = main.locator("section", { has: page.getByRole("heading", { name: "Use these first" }) });
    await expect(useFirst.getByRole("link", { name: /Milk/ })).toHaveAttribute("href", `/inventory/${milkId}`);
    await expect(useFirst.getByText("Urgent", { exact: true })).toBeVisible();
    const activity = main.locator("section", { has: page.getByRole("heading", { name: "Recent activity" }) });
    await expect(activity.getByText("Added Milk")).toBeVisible();
    await expect(activity.getByText("+5")).toBeVisible();
  });

  test("eating the milk updates points, savings, achievements and analytics", async ({ page, browser, baseURL }) => {
    const main = page.getByRole("main");

    // Record eating all of the milk today, one day before its expiry date: a rescue.
    const eaten = await page.request.post("/api/consumption", { data: { foodItemId: milkId, quantity: 1, date: day(0) } });
    expect(eaten.status()).toBe(201);
    // +10 eaten in time, +5 rescue bonus, +20 for unlocking First Food Rescue.
    expect((await eaten.json()).data.activity).toEqual({
      pointsAwarded: 35,
      unlocked: [{ code: "FIRST_FOOD_RESCUE", title: "First Food Rescue" }],
    });

    // Demo step 10: eco points update (5 for adding + 35 for the rescue).
    await page.goto("/eco");
    await expect(main.getByTestId("eco-points-total")).toHaveText("40");
    await expect(main.getByTestId("achievement-FIRST_FOOD_RESCUE")).toContainText("Unlocked on");
    await expect(main.getByTestId("achievement-FIRST_FOOD_RESCUE")).toContainText("1 of 1");
    await expect(main.getByTestId("achievement-WASTE_WARRIOR")).toContainText("1 of 15");
    await expect(main.getByTestId("points-history").locator("li")).toHaveCount(4);
    // The score now exists: everything eaten in time (100) and one rescue out of one (100).
    await expect(main.getByTestId("rescue-score-value")).toHaveText("100");
    await expect(main.getByTestId("score-part-WASTE_TREND")).toContainText("left out");

    // Demo step 11: estimated savings update (1 L eaten x Rs 66 a litre).
    await page.goto("/dashboard");
    await expect(stat(page, "Estimated money saved")).toHaveText(inr(66));
    await expect(stat(page, "Food consumed")).toHaveText("1");
    await expect(stat(page, "Eco points")).toHaveText("40");
    await expect(stat(page, "Total food items")).toHaveText("0"); // the milk is finished

    // Demo step 12: analytics reflect the activity.
    await page.goto("/analytics");
    await expect(main.getByTestId("money-saved-total")).toHaveText(inr(66));
    for (const chart of ["chart-consumption", "chart-waste-reduction", "chart-expiry", "chart-money", "chart-points"]) {
      await expect(main.getByTestId(chart)).toHaveAttribute("data-has-data", "true");
    }
    for (const chart of ["chart-waste", "chart-categories"]) {
      await expect(main.getByTestId(chart)).toHaveAttribute("data-has-data", "false");
    }

    // The same numbers through the API, and nothing for a signed-out caller.
    const eco = (await (await page.request.get("/api/eco")).json()).data;
    expect(eco.points.total).toBe(40);
    expect(eco.score.score).toBe(100);
    expect(eco.moneySaved.totalInr).toBe(66);
    expect(eco.achievements).toHaveLength(5);
    const analytics = (await (await page.request.get("/api/analytics")).json()).data;
    expect(analytics.consumptionTrend.data).toHaveLength(12);
    expect(analytics.consumptionTrend.data.at(-1)).toMatchObject({ eaten: 1, records: 1 });
    const signedOut = await browser.newContext({ baseURL });
    expect((await signedOut.request.get("/api/eco")).status()).toBe(401);
    expect((await signedOut.request.get("/api/analytics")).status()).toBe(401);
    await signedOut.close();
  });
});

test("an account with history: dashboard, eco points and analytics show the numbers from the records", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = newEmail();
  await page.context().addCookies(await registerAccount(browser, baseURL!, "Ravi Kumar", email));
  const history = await seedHistory(email);

  await page.goto("/dashboard");
  await expect(stat(page, "Total food items")).toHaveText(String(history.activeItems));
  await expect(stat(page, "Expired")).toHaveText(String(history.expiredItems));
  await expect(stat(page, "Food consumed")).toHaveText(String(history.eatenRecords));
  await expect(stat(page, "Estimated money saved")).toHaveText(inr(history.savedInr));
  const main = page.getByRole("main");
  await expect(main.getByTestId("rescue-score-value")).toHaveText(/^\d{1,3}$/);
  await expect(main.getByRole("heading", { name: "No history yet" })).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "No new reminders" })).toHaveCount(0);
  await expect(main.getByText("Milk expires tomorrow").first()).toBeVisible();
  await saveShots(browser, baseURL!, page, "/dashboard", "dashboard-with-history");

  // Eco Points: the total on this page is the total on the Dashboard, the
  // history is listed, and the achievements the records have earned are unlocked.
  const dashboardPoints = await stat(page, "Eco points").innerText();
  await page.goto("/eco");
  await expect(main.getByTestId("eco-points-total")).toHaveText(dashboardPoints);
  await expect(main.getByTestId("achievement-FIRST_FOOD_RESCUE")).toContainText("Unlocked on");
  await expect(main.getByTestId("achievement-WASTE_WARRIOR")).toContainText("15 of 15"); // 17 records, shown capped
  await expect(main.getByTestId("achievement-SMART_SHOPPER")).toContainText("3 of 10");
  await expect(main.getByTestId("achievement-FRESHNESS_CHAMPION")).toContainText("5 of 10");
  await expect(main.getByTestId("points-history").locator("li").first()).toBeVisible();
  // The long history scrolls inside its card: the page ends where the content ends.
  const blankBelowContent = await page.evaluate(() => {
    const content = document.querySelector("main")!.getBoundingClientRect().bottom + window.scrollY;
    return document.documentElement.scrollHeight - content;
  });
  expect(blankBelowContent).toBeLessThan(50);
  for (const part of ["EATEN_IN_TIME", "RESCUES", "WASTE_TREND"]) {
    await expect(main.getByTestId(`score-part-${part}`)).toContainText("/ 100");
  }
  await saveShots(browser, baseURL!, page, "/eco", "eco-with-history");

  // Analytics: all seven charts have data, and the savings total matches the records.
  await page.goto("/analytics");
  await expect(main.locator("[data-has-data='true']")).toHaveCount(7);
  await expect(main.getByTestId("money-saved-total")).toHaveText(inr(history.savedInr));
  await saveShots(browser, baseURL!, page, "/analytics", "analytics-with-history");
});

test("profile: rename, change password, log out, log in with the new password (AC-36)", async ({ page, browser, baseURL }) => {
  const email = newEmail();
  const NEW_PASSWORD = "a-better-password";
  await page.context().addCookies(await registerAccount(browser, baseURL!, "Meera Nair", email));
  // A second browser signed in to the same account, to show that changing the password signs it out.
  const otherBrowser = await browser.newContext({ baseURL });
  const otherLogin = await otherBrowser.request.post("/api/auth/login", { data: { email, password: PASSWORD } });
  expect(otherLogin.status()).toBe(200);

  await page.goto("/profile");
  const main = page.getByRole("main");
  await expect(main.getByTestId("account-name")).toHaveText("Meera Nair");
  await expect(main.getByTestId("account-email")).toHaveText(email);
  await expect(main.getByText("Personal account")).toBeVisible();

  // Rename: a blank name is refused under the field, a real one is saved everywhere.
  await main.getByLabel("Your name").fill("   ");
  await main.getByRole("button", { name: "Save name" }).click();
  await expect(main.getByRole("alert").filter({ hasText: "Enter a name" })).toBeVisible();
  await main.getByLabel("Your name").fill("Meera N. Iyer");
  await main.getByRole("button", { name: "Save name" }).click();
  await expect(main.getByTestId("account-name")).toHaveText("Meera N. Iyer");
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Hello, Meera" })).toBeVisible();
  await page.goto("/profile");
  await expect(main.getByLabel("Your name")).toHaveValue("Meera N. Iyer");

  // Change password: each mistake is explained under its own field.
  const current = main.getByLabel("Current password");
  const next = main.getByLabel("New password", { exact: true });
  const confirm = main.getByLabel("Confirm new password");
  const submit = main.getByRole("button", { name: "Change password" });
  await current.fill(PASSWORD);
  await next.fill(NEW_PASSWORD);
  await confirm.fill("something-else");
  await submit.click();
  await expect(main.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  await current.fill("not-my-password");
  await confirm.fill(NEW_PASSWORD);
  await submit.click();
  await expect(main.getByRole("alert").filter({ hasText: "Current password is incorrect" })).toBeVisible();
  await current.fill(PASSWORD);
  await next.fill("short");
  await confirm.fill("short");
  await submit.click();
  await expect(main.getByRole("alert").filter({ hasText: "at least 8 characters" })).toBeVisible();

  await saveShots(browser, baseURL!, page, "/profile", "profile");

  // The real change. This browser stays signed in; the other one is signed out.
  await current.fill(PASSWORD);
  await next.fill(NEW_PASSWORD);
  await confirm.fill(NEW_PASSWORD);
  await submit.click();
  await expect(page.getByText("Password changed.")).toBeVisible();
  await expect(current).toHaveValue("");
  await page.reload();
  await expect(main.getByTestId("account-name")).toHaveText("Meera N. Iyer");
  expect((await otherBrowser.request.get("/api/eco")).status()).toBe(401);
  await otherBrowser.close();

  // Log out from the Profile page, then only the new password works.
  await main.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email or password is incorrect" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Hello, Meera" })).toBeVisible();
});

test("profile: the demo account's name and password cannot be changed", async ({ page }) => {
  const DEMO = { email: "demo@gudfood.app", password: "gudfood-demo" };
  const login = await page.request.post("/api/auth/login", { data: DEMO });
  expect(login.status()).toBe(200);

  // Both cards say so before anything is typed.
  await page.goto("/profile");
  const main = page.getByRole("main");
  await expect(main.getByText("Demo account", { exact: true })).toBeVisible();
  await expect(main.getByTestId("demo-name-note")).toContainText("Its name cannot be changed");
  await expect(main.getByTestId("demo-password-note")).toContainText("Its password cannot be changed");
  const nameBefore = await main.getByTestId("account-name").innerText();

  // Renaming is refused in the form and by the server, and the name stays as it was.
  await main.getByLabel("Your name").fill("Renamed by a visitor");
  await main.getByRole("button", { name: "Save name" }).click();
  await expect(main.getByRole("alert").filter({ hasText: "The demo account's name cannot be changed" })).toBeVisible();
  const rename = await page.request.patch("/api/profile", { data: { name: "Renamed by a visitor" } });
  expect(rename.status()).toBe(403);
  expect((await rename.json()).error.message).toBe("The demo account's name cannot be changed");
  await page.reload();
  await expect(main.getByTestId("account-name")).toHaveText(nameBefore);

  // Trying anyway, with the right current password, is refused in the form.
  await main.getByLabel("Current password").fill(DEMO.password);
  await main.getByLabel("New password", { exact: true }).fill("another-password");
  await main.getByLabel("Confirm new password").fill("another-password");
  await main.getByRole("button", { name: "Change password" }).click();
  await expect(main.getByRole("alert").filter({ hasText: "The demo account's password cannot be changed" })).toBeVisible();

  // The server refuses it too, whatever the browser sends, and the password is unchanged.
  const direct = await page.request.post("/api/profile/password", {
    data: { currentPassword: DEMO.password, newPassword: "another-password" },
  });
  expect(direct.status()).toBe(403);
  expect((await direct.json()).error.message).toBe("The demo account's password cannot be changed");
  const stillWorks = await page.request.post("/api/auth/login", { data: DEMO });
  expect(stillWorks.status()).toBe(200);
  const changed = await page.request.post("/api/auth/login", { data: { ...DEMO, password: "another-password" } });
  expect(changed.status()).toBe(400);
});

// ---------------------------------------------------------------------------
// Fixture: eight weeks of kitchen history for one account
// ---------------------------------------------------------------------------
//
// Written the way the app writes it: a consumption record's daysLeft,
// beforeExpiry, rescued and estimatedValueInr follow the contract, and every
// record that would have earned points has its points row (same dedupe keys
// as src/server/insights/points.ts). Zero-waste weeks and achievements are
// NOT written here: the app pays those itself when the Dashboard loads.

type FixtureItem = {
  name: string;
  category: string;
  quantity: number; // bought
  unit: string;
  priceInr: number;
  bought: number; // days from today (negative = in the past)
  expires: number; // days from today
  eaten?: [daysFromToday: number, quantity: number][];
  wasted?: [daysFromToday: number, quantity: number, reason: string][];
};

const HISTORY: FixtureItem[] = [
  { name: "Curd", category: "DAIRY", quantity: 1, unit: "pack", priceInr: 45, bought: -52, expires: -45, eaten: [[-47, 1]] },
  { name: "Apples", category: "FRUITS", quantity: 6, unit: "pcs", priceInr: 120, bought: -45, expires: -30, eaten: [[-40, 3], [-36, 3]] },
  { name: "Bread", category: "GRAINS", quantity: 1, unit: "pack", priceInr: 45, bought: -40, expires: -35, eaten: [[-37, 0.5]], wasted: [[-34, 0.5, "EXPIRED"]] },
  { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", priceInr: 66, bought: -33, expires: -29, eaten: [[-30, 1]] },
  { name: "Spinach", category: "VEGETABLES", quantity: 1, unit: "bunch", priceInr: 30, bought: -30, expires: -26, wasted: [[-25, 1, "SPOILED"]] },
  { name: "Chicken breast", category: "MEAT", quantity: 500, unit: "g", priceInr: 180, bought: -26, expires: -20, eaten: [[-24, 250], [-22, 250]] },
  { name: "Bananas", category: "FRUITS", quantity: 6, unit: "pcs", priceInr: 48, bought: -20, expires: -14, eaten: [[-17, 4]], wasted: [[-13, 2, "EXPIRED"]] },
  { name: "Paneer", category: "DAIRY", quantity: 200, unit: "g", priceInr: 95, bought: -16, expires: -9, eaten: [[-10, 200]] },
  { name: "Basmati rice", category: "GRAINS", quantity: 5, unit: "kg", priceInr: 400, bought: -50, expires: 200, eaten: [[-44, 1], [-31, 1], [-18, 1], [-9, 1], [-3, 0.5]] },
  { name: "Eggs", category: "DAIRY", quantity: 12, unit: "pcs", priceInr: 84, bought: -12, expires: 3, eaten: [[-9, 4], [-5, 4], [-2, 2]] },
  { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", priceInr: 66, bought: -2, expires: 1 },
  { name: "Tomatoes", category: "VEGETABLES", quantity: 500, unit: "g", priceInr: 40, bought: -1, expires: 5 },
  { name: "Orange juice", category: "BEVERAGES", quantity: 1, unit: "L", priceInr: 120, bought: -3, expires: 9 },
  { name: "Coriander", category: "VEGETABLES", quantity: 1, unit: "bunch", priceInr: 15, bought: -6, expires: -1 },
];

const round2 = (value: number) => Math.round(value * 100) / 100;
const utcDay = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
/** Midday (local time) on a day relative to today: a believable "when it was recorded". */
function noon(daysFromToday: number, hour = 12): Date {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  date.setHours(hour, 0, 0, 0);
  return date;
}

async function seedHistory(email: string) {
  const db = new PrismaClient({ datasourceUrl: `file:${join(__dirname, "..", ".tmp", "e2e.db")}` });
  const summary = { activeItems: 0, expiredItems: 0, eatenRecords: 0, savedInr: 0 };
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const userId = user.id;
    // The account has existed for the whole of its history. A zero-waste week
    // only counts from the account's first day, so this matters.
    await db.user.update({ where: { id: userId }, data: { createdAt: noon(-60) } });
    const points = (pointsEarned: number, reason: string, description: string, dedupeKey: string, foodItemId: string, createdAt: Date) =>
      db.ecoPointsTransaction.create({ data: { userId, points: pointsEarned, reason, description, dedupeKey, foodItemId, createdAt } });

    for (const fixture of HISTORY) {
      const eatenTotal = (fixture.eaten ?? []).reduce((total, [, quantity]) => total + quantity, 0);
      const wastedTotal = (fixture.wasted ?? []).reduce((total, [, quantity]) => total + quantity, 0);
      const left = round2(fixture.quantity - eatenTotal - wastedTotal);
      const finished = left <= 0;
      const unitPrice = fixture.priceInr / fixture.quantity;

      const item = await db.foodItem.create({
        data: {
          userId,
          name: fixture.name,
          category: fixture.category,
          quantity: finished ? 0 : left,
          initialQuantity: fixture.quantity,
          unit: fixture.unit,
          purchaseDate: utcDay(day(fixture.bought)),
          expiryDate: utcDay(day(fixture.expires)),
          storageLocation: fixture.category === "GRAINS" ? "PANTRY" : "REFRIGERATOR",
          priceInr: fixture.priceInr,
          status: finished ? "FINISHED" : "ACTIVE",
          finishedAt: finished ? noon(Math.max(...[...(fixture.eaten ?? []), ...(fixture.wasted ?? [])].map(([when]) => when))) : null,
          createdAt: noon(fixture.bought, 10),
        },
      });
      await points(5, "ITEM_ADDED", `Added ${fixture.name} to your kitchen`, `ITEM_ADDED:${item.id}`, item.id, noon(fixture.bought, 10));
      if (!finished) {
        summary.activeItems += 1;
        if (fixture.expires < 0) summary.expiredItems += 1;
      }

      for (const [when, quantity] of fixture.eaten ?? []) {
        const daysLeft = fixture.expires - when;
        const record = await db.consumptionRecord.create({
          data: {
            userId,
            foodItemId: item.id,
            quantity,
            consumedOn: utcDay(day(when)),
            daysLeft,
            beforeExpiry: daysLeft >= 0,
            rescued: daysLeft >= 0 && daysLeft <= 2,
            estimatedValueInr: round2(quantity * unitPrice),
            createdAt: noon(when, 13),
          },
        });
        summary.eatenRecords += 1;
        if (daysLeft >= 0) {
          summary.savedInr += round2(quantity * unitPrice);
          await points(10, "CONSUMED_BEFORE_EXPIRY", `Ate ${fixture.name} before its expiry date`, `CONSUMED:${record.id}`, item.id, noon(when, 13));
        }
        if (daysLeft >= 0 && daysLeft <= 2) {
          await points(5, "RESCUE_BONUS", `Rescue bonus: ${fixture.name} was used with 2 days or less to go`, `RESCUE:${record.id}`, item.id, noon(when, 13));
        }
      }
      for (const [when, quantity, reason] of fixture.wasted ?? []) {
        await db.wasteRecord.create({
          data: {
            userId,
            foodItemId: item.id,
            quantity,
            wastedOn: utcDay(day(when)),
            reason,
            estimatedValueInr: round2(quantity * unitPrice),
            createdAt: noon(when, 19),
          },
        });
      }
    }

    // Shopping: three purchases that count towards Smart Shopper, one still pending.
    await db.shoppingItem.createMany({
      data: [
        { userId, name: "Atta", status: "PURCHASED", purchasedAt: noon(-20) },
        { userId, name: "Dal", status: "PURCHASED", purchasedAt: noon(-12) },
        { userId, name: "Onions", status: "PURCHASED", purchasedAt: noon(-4) },
        { userId, name: "Curd", status: "PENDING" },
      ],
    });

    // Two unread reminders, for the Dashboard preview.
    const milk = await db.foodItem.findFirstOrThrow({ where: { userId, name: "Milk", status: "ACTIVE" } });
    const coriander = await db.foodItem.findFirstOrThrow({ where: { userId, name: "Coriander" } });
    await db.notification.createMany({
      data: [
        { userId, foodItemId: milk.id, type: "D1", title: "Milk expires tomorrow", message: "1 L in the refrigerator reaches its expiry date tomorrow.", createdAt: noon(0, 8) },
        { userId, foodItemId: coriander.id, type: "EXPIRED", title: "Coriander has expired", message: "Its expiry date was yesterday. Record what happened to it.", createdAt: noon(0, 8) },
      ],
    });
  } finally {
    await db.$disconnect();
  }
  return summary;
}
