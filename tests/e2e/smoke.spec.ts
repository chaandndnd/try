import { expect, test } from "@playwright/test";

// The thin end-to-end slice: every layer (browser, API, session, database)
// is exercised once.

const addDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

test("signed-out visitors are sent to the login page", async ({ page, request }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  const response = await request.get("/api/food");
  expect(response.status()).toBe(401);
});

test("register, add milk expiring tomorrow, see it as Urgent, log out", async ({ page }) => {
  const email = `e2e-${Date.now()}@test.local`;

  await page.goto("/register");
  await page.getByLabel("Your name").fill("Asha Sharma");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-good-password");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Hello, Asha" })).toBeVisible();

  await page.getByRole("link", { name: /quick add food/i }).click();
  await expect(page).toHaveURL(/\/inventory\/new$/);
  await page.getByLabel("Name").fill("Milk");
  await page.getByLabel("Category").click();
  await page.getByRole("option", { name: "Dairy" }).click();
  await page.getByLabel("Expiry date").fill(addDays(1));
  await page.getByLabel("Estimated price (₹)").fill("66");
  await page.getByRole("button", { name: "Add to inventory" }).click();

  await expect(page).toHaveURL(/\/inventory$/);
  const main = page.getByRole("main");
  await expect(main.getByText("Milk", { exact: true })).toBeVisible();
  await expect(main.getByText("Urgent", { exact: true })).toBeVisible();
  await expect(main.getByText(/Expires tomorrow/)).toBeVisible();

  // The session is real: after logging out the dashboard is closed again.
  await page.getByRole("button", { name: "Log out" }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("validation errors are shown next to the fields", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Fill in demo details" }).click();
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/inventory/new");
  await page.getByLabel("Quantity").fill("0");
  await page.getByRole("button", { name: "Add to inventory" }).click();
  // Each message is an alert placed under its own field.
  const alerts = page.getByRole("main").getByRole("alert");
  await expect(alerts.filter({ hasText: "Enter a name" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Quantity must be more than 0" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Choose a category" })).toBeVisible();
  await expect(alerts.filter({ hasText: "Enter a valid date" })).toBeVisible();
});
