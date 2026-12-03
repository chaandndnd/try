// Loads reference data and the demo account.  Run by:  npm run setup
//
// Safe to run again: recipes and achievements are updated in place, and the
// demo account is only created if it does not exist yet.
//
// DEMO DATA: everything under the account demo@gudfood.app is sample data
// made up for demonstrations. It is marked with isDemo = true and the app
// shows a "Demo data" label whenever that account is signed in. Its history
// is in ./demo-history.ts.
//
// This script uses the app's own service functions, which are marked
// "server-only", so it is started with:  tsx --conditions=react-server

import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { syncNotifications } from "../src/server/pantry/notifications";
import { ACHIEVEMENTS } from "./data/achievements";
import { RECIPES } from "./data/recipes";
import { seedDemoHistory } from "./demo-history";

export const DEMO_EMAIL = "demo@gudfood.app";
export const DEMO_PASSWORD = "gudfood-demo";
const DEMO_HISTORY_DAYS = 70; // a little longer than the history in demo-history.ts

async function seedAchievements() {
  for (const [position, achievement] of ACHIEVEMENTS.entries()) {
    await db.achievement.upsert({
      where: { code: achievement.code },
      create: { ...achievement, position },
      update: { ...achievement, position },
    });
  }
  console.log(`  achievements: ${ACHIEVEMENTS.length}`);
}

async function seedRecipes() {
  for (const recipe of RECIPES) {
    const { ingredients, steps, ...fields } = recipe;
    const saved = await db.recipe.upsert({
      where: { slug: recipe.slug },
      create: fields,
      update: fields,
    });
    // Replace the ingredient and step lists so edits to the dataset apply.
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
  console.log(`  recipes: ${RECIPES.length}`);
}

async function seedDemoAccount() {
  const existing = await db.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    console.log("  demo account: already present, left as it is");
    return;
  }
  const user = await db.user.create({
    data: {
      email: DEMO_EMAIL,
      name: "Demo Household",
      isDemo: true,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      // The demo household "joined" before its history starts: zero-waste
      // weeks only count from the day an account was created.
      createdAt: new Date(Date.now() - DEMO_HISTORY_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  // Eight weeks of sample history, replayed through the app's own logic.
  const steps = await seedDemoHistory(user.id);
  // Reminders for what is in the kitchen today.
  await syncNotifications(user.id);
  const items = await db.foodItem.count({ where: { userId: user.id, status: "ACTIVE", deletedAt: null } });
  console.log(`  demo account: ${DEMO_EMAIL} / ${DEMO_PASSWORD} (${items} items in the kitchen, ${steps} past actions)`);
}

async function main() {
  console.log("Seeding gudfood.");
  await seedAchievements();
  await seedRecipes();
  await seedDemoAccount();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
