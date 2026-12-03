// AC-21 (recipes load), AC-22 and AC-23 against the real test database:
// getRecommendations / listRecipes / getRecipeBySlug with real inventory rows.

import { beforeAll, describe, expect, it } from "vitest";
import { createTestItem, createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { RECIPES } from "../../../prisma/data/recipes";
import { getRecipeBySlug, getRecommendations, listRecipes } from "./recommend";
import { loadRecipesIntoTestDb } from "./test-support";

beforeAll(async () => {
  await loadRecipesIntoTestDb();
});

describe("recipes in the database", () => {
  it("loads every recipe with ingredients and steps", async () => {
    expect(await db.recipe.count()).toBeGreaterThanOrEqual(RECIPES.length);
    const shake = await getRecipeBySlug((await createTestUser()).id, "banana-milkshake");
    expect(shake.ingredients.length).toBeGreaterThanOrEqual(3);
    expect(shake.steps.length).toBeGreaterThanOrEqual(3);
  });

  it("lists all recipes A to Z and applies filters", async () => {
    const user = await createTestUser();
    const all = await listRecipes(user.id);
    expect(all.length).toBe(RECIPES.length);
    expect(all.map((r) => r.title)).toEqual([...all.map((r) => r.title)].sort((a, b) => a.localeCompare(b)));
    const veg = await listRecipes(user.id, { diet: "VEG" });
    expect(veg.every((r) => r.isVegetarian)).toBe(true);
    const quick = await listRecipes(user.id, { maxMinutes: 15 });
    expect(quick.every((r) => r.cookingMinutes <= 15)).toBe(true);
  });

  it("answers 404 for an unknown slug", async () => {
    const user = await createTestUser();
    await expect(getRecipeBySlug(user.id, "no-such-recipe")).rejects.toMatchObject({ status: 404 });
  });
});

describe("getRecommendations", () => {
  it("recommends nothing for a user with no items", async () => {
    const user = await createTestUser();
    expect(await getRecommendations(user.id)).toEqual([]);
  });

  it("demo step: milk expiring tomorrow puts milk recipes first", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Milk", expiresIn: 1 });
    const result = await getRecommendations(user.id);
    expect(result.length).toBeGreaterThanOrEqual(4);
    const top = result[0];
    expect(top.usesExpiring).toEqual(["Milk"]);
    expect(top.reason).toContain("Milk (expires tomorrow)");
    expect(result.slice(0, 4).every((r) => r.have.some((h) => h.itemName === "Milk"))).toBe(true);
  });

  it("ignores expired, finished and deleted items", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Milk", expiresIn: -1 });
    const finished = await createTestItem(user.id, { name: "Banana", expiresIn: 2 });
    await db.foodItem.update({ where: { id: finished.id }, data: { status: "FINISHED", quantity: 0 } });
    const deleted = await createTestItem(user.id, { name: "Eggs", expiresIn: 2 });
    await db.foodItem.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    expect(await getRecommendations(user.id)).toEqual([]);
  });

  it("only reads the signed-in user's items", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    await createTestItem(owner.id, { name: "Milk", expiresIn: 1 });
    expect(await getRecommendations(other.id)).toEqual([]);
  });

  it("applies the diet filter", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Eggs", expiresIn: 2 });
    await createTestItem(user.id, { name: "Milk", expiresIn: 2 });
    const veg = await getRecommendations(user.id, { diet: "VEG" });
    expect(veg.every((r) => r.recipe.isVegetarian)).toBe(true);
    const nonVeg = await getRecommendations(user.id, { diet: "NON_VEG" });
    expect(nonVeg.length).toBeGreaterThan(0);
    expect(nonVeg.every((r) => !r.recipe.isVegetarian)).toBe(true);
  });
});

describe("getRecipeBySlug", () => {
  it("marks each ingredient in stock or missing, and ignores expired items", async () => {
    const user = await createTestUser();
    await createTestItem(user.id, { name: "Milk", expiresIn: 2 });
    await createTestItem(user.id, { name: "Banana", expiresIn: -3 });
    const detail = await getRecipeBySlug(user.id, "banana-milkshake");
    const byName = Object.fromEntries(detail.ingredients.map((i) => [i.name, i]));
    expect(byName["Milk"].inStock).toMatchObject({ itemName: "Milk", daysLeft: 2 });
    expect(byName["Bananas"].inStock).toBeNull();
    expect(detail.match?.missing).toEqual(["Bananas"]);
  });
});
