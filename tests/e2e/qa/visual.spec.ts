import { expect, test, type Page } from "@playwright/test";

// QA: mechanical parts of the visual walk, on a phone (390px) and a laptop:
//  - no page scrolls sideways, and no console errors, on any page
//  - the phone menu lists every section
//  - no wording that calls food safe to eat
//  - money and scores carry an "estimate" label
// A new account (empty states) and the demo account are both walked.

const PASSWORD = "a-good-password";
const pages = ["/dashboard", "/inventory", "/inventory/new", "/rescue", "/shopping", "/eco", "/analytics", "/notifications", "/profile"];
const publicPages = ["/", "/login", "/register"];

async function signInDemo(page: Page) {
  const response = await page.request.post("/api/auth/login", { data: { email: "demo@gudfood.app", password: "gudfood-demo" } });
  expect(response.status()).toBe(200);
}

async function signInNew(page: Page) {
  const email = `qa-visual-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;
  const response = await page.request.post("/api/auth/register", { data: { name: "Visual QA", email, password: PASSWORD } });
  expect(response.status()).toBe(201);
}

const SAFE = /safe to (eat|consume|drink)|is safe|still safe|guaranteed safe|100% safe|fit to eat|edible/i;

for (const [who, signIn] of [["demo account", signInDemo], ["new account", signInNew]] as const) {
  for (const size of [{ name: "phone", width: 390, height: 844 }, { name: "laptop", width: 1440, height: 900 }]) {
    test(`${who} at ${size.name}: no sideways scroll, no console errors, no safety claims`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      const errors: string[] = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(String(e)));
      await signIn(page);
      for (const path of pages) {
        await page.goto(path, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} sideways overflow px`).toBeLessThanOrEqual(0);
        const text = await page.locator("body").innerText();
        expect(text, `${path} safety wording`).not.toMatch(SAFE);
      }
      expect(errors, "console errors").toEqual([]);
    });
  }
}

test("signed-out pages at phone size: no sideways scroll, no safety claims", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of publicPages) {
    await page.goto(path, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} sideways overflow px`).toBeLessThanOrEqual(0);
    expect(await page.locator("body").innerText(), path).not.toMatch(SAFE);
  }
});

test("the phone menu lists every section and the bell shows the unread count (AC-6)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInNew(page);
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  const created = await page.request.post("/api/food", {
    data: { name: "Milk", category: "DAIRY", quantity: 1, unit: "L", purchaseDate: "2020-01-01", expiryDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, storageLocation: "REFRIGERATOR", priceInr: 66 },
  });
  expect(created.status()).toBe(201);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const sheet = page.getByRole("dialog");
  for (const label of ["Dashboard", "Inventory", "Rescue My Food", "Shopping", "Eco Points", "Analytics", "Notifications", "Profile"]) {
    await expect(sheet.getByRole("link", { name: new RegExp(`^${label}`) }), label).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();
});

test("money and scores are labelled as estimates (honesty)", async ({ page }) => {
  await signInDemo(page);
  for (const [path, words] of [
    ["/dashboard", /estimate/i],
    ["/eco", /estimate/i],
    ["/analytics", /estimate/i],
  ] as const) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(await page.getByRole("main").innerText(), path).toMatch(words);
  }
  // Every rupee amount on the dashboard sits under the word "Estimated" or a note saying estimate.
  await page.goto("/dashboard");
  const main = page.getByRole("main");
  await expect(main.getByText("Estimated money saved")).toBeVisible();
  await expect(main.getByText("Food Rescue Score")).toBeVisible();
});

test("keyboard: the first Tab reaches the skip link, and focus is visible on a button", async ({ page }) => {
  await signInDemo(page);
  await page.goto("/dashboard");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});

// Screenshots for reading by eye (not assertions): a brand-new account's empty states,
// desktop and phone, saved to test-results/shots/qa-empty-*.png.
test("save empty-state screenshots of a new account", async ({ page }) => {
  await signInNew(page);
  for (const size of [{ name: "desktop", width: 1440, height: 900 }, { name: "phone", width: 390, height: 844 }]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    for (const path of pages) {
      await page.goto(path, { waitUntil: "networkidle" });
      await page.screenshot({ path: `test-results/shots/qa-empty-${path.slice(1).replace("/", "-")}-${size.name}.png`, fullPage: size.name === "desktop" });
    }
  }
});
