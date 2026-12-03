// Test helper for the rescue tests: loads the recipe dataset into the test
// database the same way prisma/seed.ts does. Recipes are shared reference
// data, so loading them twice is harmless (upsert by slug).
// Not imported by any app code.

import { db } from "@/lib/db";
import { RECIPES } from "../../../prisma/data/recipes";

export async function loadRecipesIntoTestDb(): Promise<void> {
  for (const recipe of RECIPES) {
    const { ingredients, steps, ...fields } = recipe;
    const saved = await db.recipe.upsert({ where: { slug: recipe.slug }, create: fields, update: fields });
    await db.recipeIngredient.deleteMany({ where: { recipeId: saved.id } });
    await db.recipeStep.deleteMany({ where: { recipeId: saved.id } });
    await db.recipeIngredient.createMany({
      data: ingredients.map((ingredient, position) => ({
        recipeId: saved.id,
        position,
        name: ingredient.name,
        matchKeywords: ingredient.matchKeywords.join(",").toLowerCase(),
        amount: ingredient.amount,
        isOptional: ingredient.isOptional ?? false,
      })),
    });
    await db.recipeStep.createMany({
      data: steps.map((text, position) => ({ recipeId: saved.id, position, text })),
    });
  }
}
