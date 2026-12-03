import "server-only";
import { db } from "@/lib/db";
import { todayIso } from "@/lib/dates";
import { notFound } from "@/lib/errors";
import type { Freshness } from "@/lib/freshness";
import { getActiveItems } from "@/server/shared/inventory";
import {
  findItemFor,
  matchRecipe,
  passesFilters,
  recommend,
  type MatcherRecipe,
} from "./matcher";

// SEAM: recipe recommendations  (contract: context/contracts.md, "Seams")
//
// The dashboard calls getRecommendations() for its "Rescue My Food" section;
// the Rescue page and the recipe API call all three functions here. This file
// only loads data (recipes from the database, the user's items through
// getActiveItems) and hands it to the pure matcher in matcher.ts.
//
// Recipes are shared reference data: any signed-in user can read them. What is
// personal is the match against that user's own items, so every function takes
// userId first and only ever reads that user's inventory.

export type RecommendationFilters = {
  diet?: "ALL" | "VEG" | "NON_VEG";
  maxMinutes?: number;
  limit?: number;
};

export type RecipeRecommendation = {
  recipe: {
    id: string;
    slug: string;
    title: string;
    description: string;
    imagePath: string;
    cookingMinutes: number;
    servings: number;
    isVegetarian: boolean;
  };
  /** Required or optional ingredients found in the user's (non-expired) inventory. */
  have: {
    ingredient: string;
    itemId: string;
    itemName: string;
    daysLeft: number;
    freshness: Freshness;
  }[];
  /** Names of required ingredients that are not in stock. */
  missing: string[];
  /** Share of required ingredients in stock, 0 to 100. */
  matchPercent: number;
  /** Names of matched inventory items that are Urgent or Use Soon. */
  usesExpiring: string[];
  /** One sentence shown to the user: why this recipe is suggested. */
  reason: string;
  /** Ranking value; higher is recommended first. */
  score: number;
};

/** A recipe in the "All recipes" list. */
export type RecipeSummary = RecipeRecommendation["recipe"];

/** One ingredient on the recipe page, with what the user has for it. */
export type RecipeIngredientView = {
  name: string;
  amount: string;
  isOptional: boolean;
  inStock: { itemName: string; daysLeft: number; freshness: Freshness } | null;
};

/** The full recipe page: ingredients with stock status, steps, and the match. */
export type RecipeDetail = {
  recipe: RecipeSummary;
  ingredients: RecipeIngredientView[];
  steps: string[];
  /** Null when none of the required ingredients are in stock. */
  match: RecipeRecommendation | null;
};

const recipeInclude = {
  ingredients: { orderBy: { position: "asc" } },
  steps: { orderBy: { position: "asc" } },
} as const;

type RecipeRow = NonNullable<Awaited<ReturnType<typeof loadRecipeRow>>>;

function loadRecipeRow(slug: string) {
  return db.recipe.findUnique({ where: { slug }, include: recipeInclude });
}

function toSummary(row: {
  id: string;
  slug: string;
  title: string;
  description: string;
  imagePath: string;
  cookingMinutes: number;
  servings: number;
  isVegetarian: boolean;
}): RecipeSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    imagePath: row.imagePath,
    cookingMinutes: row.cookingMinutes,
    servings: row.servings,
    isVegetarian: row.isVegetarian,
  };
}

function toMatcherRecipe(row: RecipeRow): MatcherRecipe {
  return {
    ...toSummary(row),
    ingredients: row.ingredients.map((i) => ({
      name: i.name,
      matchKeywords: splitKeywords(i.matchKeywords),
      isOptional: i.isOptional,
    })),
  };
}

/** Keywords are stored comma-separated: "curd,yogurt" -> ["curd", "yogurt"]. */
function splitKeywords(stored: string): string[] {
  return stored
    .split(",")
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word.length > 0);
}

/** Every recipe (with its ingredients) as the matcher needs it. */
async function loadMatcherRecipes(): Promise<MatcherRecipe[]> {
  const rows = await db.recipe.findMany({ include: recipeInclude, orderBy: { title: "asc" } });
  return rows.map(toMatcherRecipe);
}

/**
 * Recipes the user can cook, best first: expiring items weigh more, expired,
 * finished and deleted items never count. See matcher.ts for the rules.
 */
export async function getRecommendations(
  userId: string,
  filters: RecommendationFilters = {},
  today: string = todayIso(),
): Promise<RecipeRecommendation[]> {
  const [recipes, items] = await Promise.all([loadMatcherRecipes(), getActiveItems(userId, today)]);
  return recommend(recipes, items, filters);
}

/** Every recipe that passes the filters, A to Z. For the "All recipes" section. */
export async function listRecipes(
  userId: string,
  filters: RecommendationFilters = {},
): Promise<RecipeSummary[]> {
  void userId; // recipes are shared reference data; kept for the contract's "userId first" rule
  const rows = await db.recipe.findMany({ orderBy: { title: "asc" } });
  const summaries = rows.filter((row) => passesFilters(row, filters)).map(toSummary);
  return filters.limit !== undefined ? summaries.slice(0, filters.limit) : summaries;
}

/** One recipe by its slug, with what the user has for each ingredient. */
export async function getRecipeBySlug(
  userId: string,
  slug: string,
  today: string = todayIso(),
): Promise<RecipeDetail> {
  const row = await loadRecipeRow(slug);
  if (!row) throw notFound("Recipe");
  const items = await getActiveItems(userId, today);
  const recipe = toMatcherRecipe(row);

  const ingredients = recipe.ingredients.map((ingredient, index) => {
    const item = findItemFor(ingredient.matchKeywords, items);
    return {
      name: ingredient.name,
      amount: row.ingredients[index].amount,
      isOptional: ingredient.isOptional,
      inStock: item ? { itemName: item.name, daysLeft: item.daysLeft, freshness: item.freshness } : null,
    };
  });

  return {
    recipe: toSummary(row),
    ingredients,
    steps: row.steps.map((step) => step.text),
    match: matchRecipe(recipe, items),
  };
}
