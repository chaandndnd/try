import { expect, test, type Page } from "@playwright/test";

// QA: the 12-step demo from context/brief.md (AC-10), on a newly registered
// account, driven only through the browser the way a person would.
// Each step is asserted; numbers are read before and after so the test
// proves a change rather than a fixed value.

const day = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const inr = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

/** The big number on a dashboard stat card, found by the card's label. */
function stat(page: Page, label: string) {
  return page
    .getByTestId("dashboard-stats")
    .locator(":scope > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("p.font-heading");
}

test("the 12-step demo passes on a newly registered account (AC-10)", async ({ page }) => {
  const email = `qa-demo-${Date.now()}@test.local`;
  const main = page.getByRole("main");

  // 1. Register and log in.
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Demo Faculty");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-good-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // 2. Open the dashboard (a new account starts at zero).
  await expect(page.getByRole("heading", { name: "Hello, Demo" })).toBeVisible();
  await expect(stat(page, "Estimated money saved")).toHaveText(inr(0));
  await expect(stat(page, "Eco points")).toHaveText("0");

  // 3. Add milk with an expiry date of tomorrow.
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
  await expect(page).toHaveURL(/\/inventory$/);

  // 4. The milk is marked Urgent.
  await expect(main.getByRole("link", { name: /Urgent.*Milk.*2 L · Expires tomorrow/ })).toBeVisible();

  // 5. The expiry reminder exists, with its badge.
  await expect(page.getByLabel("1 unread", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: /^Notifications/ }).first().click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(main.getByText("Milk: expiring tomorrow")).toBeVisible();

  // 6. Open Rescue My Food (from the navigation).
  await page.getByRole("link", { name: /^Rescue My Food/ }).first().click();
  await expect(page).toHaveURL(/\/rescue/);

  // 7. Recipes that use the milk, with a reason naming it.
  const cards = page.getByTestId("recommendation-card");
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().getByTestId("recommendation-reason")).toContainText("Milk");

  // Numbers before eating.
  await page.goto("/eco");
  const pointsBefore = Number(await main.getByTestId("eco-points-total").innerText());

  // 8. Record the milk as consumed (1 of 2 L).
  await page.goto("/inventory");
  await main.getByRole("link", { name: /Milk/ }).click();
  const stock = main.getByRole("region", { name: "Stock" });
  await stock.getByRole("button", { name: "I ate this" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Quantity (L)").fill("1");
  await dialog.getByRole("button", { name: "Record as eaten" }).click();

  // 9. The inventory quantity updates.
  await expect(stock.getByText("1 L", { exact: true })).toBeVisible();
  await page.goto("/inventory");
  await expect(main.getByRole("link", { name: /Milk.*1 L · Expires tomorrow/ })).toBeVisible();

  // 10. Eco points go up.
  await page.goto("/eco");
  await expect.poll(async () => Number(await main.getByTestId("eco-points-total").innerText())).toBeGreaterThan(pointsBefore);

  // 11. Estimated savings update: 1 L x Rs 66 a litre, labelled an estimate.
  await page.goto("/dashboard");
  await expect(stat(page, "Estimated money saved")).toHaveText(inr(66));
  await expect(stat(page, "Food consumed")).toHaveText("1");

  // 12. Analytics reflects the activity.
  await page.goto("/analytics");
  await expect(main.getByTestId("money-saved-total")).toHaveText(inr(66));
  await expect(main.getByTestId("chart-consumption")).toHaveAttribute("data-has-data", "true");
  await expect(main.getByTestId("chart-money")).toHaveAttribute("data-has-data", "true");
  await expect(main.getByTestId("chart-points")).toHaveAttribute("data-has-data", "true");
});
