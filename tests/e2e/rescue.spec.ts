import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

// Browser tests for Rescue My Food and the shopping list (demo steps 6 and 7).
// Each test registers its own user, so tests never see each other's data.
// One test writes a quantity straight into the e2e database, because the only
// other way to make an item "low stock" is the pantry's eating flow.

const dateIn = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

async function registerNewUser(page: Page): Promise<string> {
  const email = `rescue-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Rescue Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-good-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

/** Add a food item through the app's own API, signed in as the page's user. */
async function addFood(page: Page, name: string, category: string, expiresInDays: number, unit = "L") {
  const response = await page.request.post("/api/food", {
    data: {
      name,
      category,
      quantity: 1,
      unit,
      purchaseDate: dateIn(0),
      expiryDate: dateIn(expiresInDays),
      storageLocation: "REFRIGERATOR",
      priceInr: 60,
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).data.item.id as string;
}

test("milk expiring tomorrow: a milk recipe is recommended first, filters work, recipe opens", async ({ page }) => {
  await registerNewUser(page);
  await addFood(page, "Milk", "DAIRY", 1);

  await page.goto("/rescue");
  const cards = page.getByTestId("recommendation-card");
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().getByTestId("recommendation-reason")).toContainText("Milk (expires tomorrow)");

  // Vegetarian filter: the URL changes and no non-vegetarian mark remains.
  await page.getByRole("link", { name: "Vegetarian", exact: true }).click();
  await expect(page).toHaveURL(/diet=VEG/);
  await expect(page.getByRole("img", { name: "Non-vegetarian" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Vegetarian" }).first()).toBeVisible();

  // Time filter: a 60-minute recipe disappears from "All recipes".
  await page.getByRole("link", { name: "Non-vegetarian", exact: true }).click();
  await expect(page).toHaveURL(/diet=NON_VEG/);
  await expect(page.getByRole("heading", { name: "Chicken Biryani" })).toBeVisible();
  await page.getByRole("link", { name: "Up to 45 min" }).click();
  await expect(page).toHaveURL(/time=45/);
  await expect(page.getByRole("heading", { name: "Chicken Biryani" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Masala Omelette" }).first()).toBeVisible();

  // Open a recipe: ingredients with stock status and numbered steps.
  await page.goto("/rescue");
  await page.getByTestId("recommendation-card").first().click();
  await expect(page).toHaveURL(/\/rescue\/[a-z-]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("recipe-reason")).toContainText("Milk");
  await expect(page.getByTestId("ingredient-list").getByText("In stock").first()).toBeVisible();
  expect(await page.getByTestId("recipe-steps").locator("li").count()).toBeGreaterThanOrEqual(3);
});

test("shopping list: in-stock warning, add anyway, edit, purchase, undo, delete", async ({ page }) => {
  await registerNewUser(page);
  await addFood(page, "Milk", "DAIRY", 3);

  await page.goto("/shopping");
  await page.getByLabel("Item").fill("Milk");
  await page.getByRole("button", { name: "Add to list" }).click();

  // Warning shows what is in stock and asks first.
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("in-stock-matches")).toContainText("Milk: 1 L");
  await expect(page.getByTestId("pending-item")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Add anyway" }).click();
  await expect(page.getByTestId("pending-item")).toHaveCount(1);
  await expect(page.getByText("You already had some when you added this")).toBeVisible();

  // The same name cannot be added twice.
  await page.getByLabel("Item").fill("milk");
  await page.getByRole("button", { name: "Add to list" }).click();
  await expect(page.getByRole("main").getByRole("alert").filter({ hasText: "already on your list" })).toBeVisible();

  // Edit the quantity.
  const quantity = page.getByLabel("Quantity of Milk");
  await quantity.fill("3");
  const saved = page.waitForResponse((r) => r.url().includes("/api/shopping/") && r.request().method() === "PATCH");
  await quantity.press("Enter");
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel("Quantity of Milk")).toHaveValue("3");

  // Mark purchased: it moves to "Bought". Undo brings it back.
  await page.getByRole("checkbox", { name: "Mark Milk as purchased" }).click();
  await expect(page.getByTestId("purchased-item")).toHaveCount(1);
  await expect(page.getByTestId("pending-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("pending-item")).toHaveCount(1);
  await expect(page.getByTestId("purchased-item")).toHaveCount(0);

  // Delete asks first.
  await page.getByRole("button", { name: "Delete Milk" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("pending-item")).toHaveCount(0);
  await expect(page.getByText("Your list is empty")).toBeVisible();
});

test("a low-stock suggestion is added with one click and leaves the suggestions", async ({ page }) => {
  const email = await registerNewUser(page);
  const itemId = await addFood(page, "Curd", "DAIRY", 4, "pack");

  const db = new PrismaClient({ datasourceUrl: `file:${join(__dirname, "..", ".tmp", "e2e.db")}` });
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await db.foodItem.update({ where: { id: itemId, userId: user.id }, data: { quantity: 0.2 } });
  } finally {
    await db.$disconnect();
  }

  await page.goto("/shopping");
  const suggestion = page.getByTestId("suggestion").filter({ hasText: "Curd" });
  await expect(suggestion).toBeVisible();
  await expect(suggestion).toContainText("Only 0.2 pack left");

  await suggestion.getByRole("button", { name: /Add Curd/ }).click();
  await expect(page.getByTestId("pending-item").filter({ hasText: "Curd" })).toBeVisible();
  await expect(page.getByTestId("suggestion").filter({ hasText: "Curd" })).toHaveCount(0);
});

test("the recipe API answers 404, not 400, for a bad or unknown slug (S-12)", async ({ page }) => {
  await registerNewUser(page);
  for (const slug of ["no-such-recipe", "Bad_Slug!", "x".repeat(200), "..%2F..%2Fetc"]) {
    const response = await page.request.get(`/api/recipes/${slug}`);
    expect(response.status(), slug).toBe(404);
  }
  expect((await page.request.get("/api/recipes/banana-milkshake")).status()).toBe(200);
});

test("the shopping API answers 404, not 400, for an impossible or unknown id", async ({ page }) => {
  await registerNewUser(page);
  for (const id of ["no-such-id", "x".repeat(100)]) {
    const patch = await page.request.patch(`/api/shopping/${id}`, { data: { quantity: 2 } });
    expect(patch.status(), `PATCH ${id}`).toBe(404);
    const del = await page.request.delete(`/api/shopping/${id}`);
    expect(del.status(), `DELETE ${id}`).toBe(404);
  }
});

test("a long item name is truncated and the page never scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await registerNewUser(page);
  await page.goto("/shopping");
  await page.getByLabel("Item").fill("Whole wheat flour for chapati and other things for the week");
  await page.getByRole("button", { name: "Add to list" }).click();
  await expect(page.getByTestId("pending-item")).toHaveCount(1);

  const noSidewaysScroll = () =>
    page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth);
  expect(await noSidewaysScroll()).toBe(true);
  const name = page.getByTestId("pending-item").locator("p").first();
  expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true); // truncated

  await page.getByRole("checkbox", { name: /as purchased/ }).click();
  await expect(page.getByTestId("purchased-item")).toHaveCount(1);
  expect(await noSidewaysScroll()).toBe(true);
});
