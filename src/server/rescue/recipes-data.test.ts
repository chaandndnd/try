// AC-21: the recipe dataset is big enough and complete. Reads the dataset file
// and the photo folder only; no database.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RECIPES } from "../../../prisma/data/recipes";

const publicDir = join(__dirname, "..", "..", "..", "public");

describe("recipe dataset", () => {
  it("has at least 12 recipes with unique slugs", () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(RECIPES.map((r) => r.slug)).size).toBe(RECIPES.length);
  });

  it.each(RECIPES.map((r) => [r.slug, r] as const))("%s is complete", (_slug, recipe) => {
    expect(recipe.imagePath).toBe(`/images/recipes/${recipe.slug}.jpg`);
    expect(existsSync(join(publicDir, ...recipe.imagePath.split("/")))).toBe(true);
    expect(recipe.cookingMinutes).toBeGreaterThan(0);
    expect(recipe.ingredients.length).toBeGreaterThanOrEqual(3);
    expect(recipe.steps.length).toBeGreaterThanOrEqual(3);
    for (const ingredient of recipe.ingredients) {
      expect(ingredient.matchKeywords.length).toBeGreaterThan(0);
      for (const keyword of ingredient.matchKeywords) expect(keyword).toBe(keyword.toLowerCase());
    }
    // A recipe needs at least one required ingredient, or it could never be matched.
    expect(recipe.ingredients.some((i) => !i.isOptional)).toBe(true);
  });

  it("has at least 4 recipes that need milk as a required ingredient", () => {
    const withMilk = RECIPES.filter((r) =>
      r.ingredients.some((i) => !i.isOptional && i.matchKeywords.includes("milk")),
    );
    expect(withMilk.length).toBeGreaterThanOrEqual(4);
  });

  it("marks any recipe with egg, chicken or fish as non-vegetarian", () => {
    for (const recipe of RECIPES) {
      const hasMeat = recipe.ingredients.some((i) =>
        i.matchKeywords.some((k) => ["egg", "chicken", "fish", "mutton"].includes(k)),
      );
      if (hasMeat) expect(recipe.isVegetarian, recipe.slug).toBe(false);
    }
  });
});
