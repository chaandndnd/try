// The recipe matcher: pure functions, no database, no clock.
//
// Given recipes and the user's items it works out, for each recipe, which
// ingredients are in stock, which are missing, a match percentage, a score
// and a one-sentence reason. recommend.ts loads the data and calls these.
//
// The rules (context/team/briefs/rescue.md, section 5):
//   1. An ingredient matches an item when one of its keywords is a whole word
//      of the item's name, ignoring case and a trailing "s" or "es".
//   2. Only ACTIVE items with quantity above 0 and freshness other than
//      EXPIRED can match. Quantities are never compared.
//   3. Optional ingredients (staples) never count as missing and are left out
//      of matchPercent.
//   4. score = matchPercent + 25 per matched Urgent item + 10 per matched
//      Use Soon item. Only recipes with one matched required ingredient are
//      recommended.
//   5. Sort: score high first, then fewer missing, then shorter cooking time.

import type { Freshness } from "@/lib/freshness";
import type { RecipeRecommendation, RecommendationFilters } from "./recommend";

/** A recipe as the matcher needs it (loaded from the Recipe tables). */
export type MatcherRecipe = {
  id: string;
  slug: string;
  title: string;
  description: string;
  imagePath: string;
  cookingMinutes: number;
  servings: number;
  isVegetarian: boolean;
  ingredients: { name: string; matchKeywords: string[]; isOptional: boolean }[];
};

/** The part of an inventory item the matcher looks at. */
export type MatcherItem = {
  id: string;
  name: string;
  quantity: number;
  status: string;
  daysLeft: number;
  freshness: Freshness;
};

export const URGENT_BONUS = 25;
export const USE_SOON_BONUS = 10;

/** "Tomatoes" -> ["tomatoes", "tomato"]; "Milk" -> ["milk"]. All lowercase. */
function wordForms(word: string): string[] {
  const forms = [word];
  if (word.endsWith("es") && word.length > 3) forms.push(word.slice(0, -2));
  if (word.endsWith("s") && word.length > 2) forms.push(word.slice(0, -1));
  return forms;
}

/** Split a name into lowercase letter-only words: "Amul Milk 1L" -> amul, milk, l. */
function words(name: string): string[] {
  return name.toLowerCase().match(/[a-z]+/g) ?? [];
}

/** True when `keyword` is a whole word of `name` (rule 1). */
export function nameMatchesKeyword(name: string, keyword: string): boolean {
  const wanted = keyword.toLowerCase();
  return words(name).some((word) => wordForms(word).includes(wanted));
}

/** True when any keyword matches the name. */
export function nameMatchesAny(name: string, keywords: string[]): boolean {
  return keywords.some((keyword) => nameMatchesKeyword(name, keyword));
}

/** The meaningful words of a name (letters only, at least 2 long), as stemmed forms. */
function wordFormList(name: string): string[][] {
  return words(name)
    .filter((word) => word.length >= 2)
    .map(wordForms);
}

function containsWord(forms: string[][], wanted: string[]): boolean {
  return forms.some((candidate) => candidate.some((form) => wanted.includes(form)));
}

/**
 * Do two names mean the same thing? Used by the shopping list. True when every
 * word of the shorter name is a word of the other (ignoring case and a
 * trailing "s"/"es"): "Milk" and "Amul Milk 1L" overlap, "Amul Butter" and
 * "Amul Milk" do not.
 */
export function namesOverlap(a: string, b: string): boolean {
  const formsA = wordFormList(a);
  const formsB = wordFormList(b);
  if (formsA.length === 0 || formsB.length === 0) return false;
  const [shorter, longer] = formsA.length <= formsB.length ? [formsA, formsB] : [formsB, formsA];
  return shorter.every((wordForms) => containsWord(longer, wordForms));
}

/** Same words, in any order: "Milk" and "milk " are the same name; "Milk" and "Amul Milk" are not. */
export function sameName(a: string, b: string): boolean {
  return namesOverlap(a, b) && wordFormList(a).length === wordFormList(b).length;
}

/** Rule 2: can this item be used in a recipe right now? */
export function isUsable(item: MatcherItem): boolean {
  return item.status === "ACTIVE" && item.quantity > 0 && item.freshness !== "EXPIRED";
}

/** Of the usable items matching these keywords, the one that expires first. */
export function findItemFor(keywords: string[], items: MatcherItem[]): MatcherItem | null {
  const matches = items.filter((item) => isUsable(item) && nameMatchesAny(item.name, keywords));
  if (matches.length === 0) return null;
  return matches.reduce((soonest, item) => (item.daysLeft < soonest.daysLeft ? item : soonest));
}

/** "Milk" / "Milk and Bananas" / "Milk, Bananas and Rice". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function whenText(daysLeft: number): string {
  if (daysLeft <= 0) return "expires today";
  if (daysLeft === 1) return "expires tomorrow";
  return `${daysLeft} days left`;
}

/** The "why" line shown on a recommendation. */
export function buildReason(
  expiring: { itemName: string; daysLeft: number }[],
  haveCount: number,
  requiredCount: number,
): string {
  const counts = `You have ${haveCount} of ${requiredCount} ingredients.`;
  if (expiring.length === 0) return `You already have ${haveCount} of ${requiredCount} ingredients.`;
  const named = expiring.map((e) => `${e.itemName} (${whenText(e.daysLeft)})`);
  return `Uses your ${joinNames(named)}. ${counts}`;
}

/**
 * Match one recipe against the items. Returns null when no required
 * ingredient is in stock (rule 4).
 */
export function matchRecipe(recipe: MatcherRecipe, items: MatcherItem[]): RecipeRecommendation | null {
  const have: RecipeRecommendation["have"] = [];
  const missing: string[] = [];
  const matchedRequired = new Map<string, MatcherItem>(); // item id -> item, so one item counts once
  const required = recipe.ingredients.filter((i) => !i.isOptional);
  let haveRequiredCount = 0;

  for (const ingredient of recipe.ingredients) {
    const item = findItemFor(ingredient.matchKeywords, items);
    if (item) {
      have.push({
        ingredient: ingredient.name,
        itemId: item.id,
        itemName: item.name,
        daysLeft: item.daysLeft,
        freshness: item.freshness,
      });
      if (!ingredient.isOptional) {
        haveRequiredCount += 1;
        matchedRequired.set(item.id, item);
      }
    } else if (!ingredient.isOptional) {
      missing.push(ingredient.name);
    }
  }

  if (haveRequiredCount === 0) return null;

  const matchPercent = Math.round((haveRequiredCount / required.length) * 100);
  const expiringItems = [...matchedRequired.values()].filter(
    (item) => item.freshness === "URGENT" || item.freshness === "USE_SOON",
  );
  const bonus = expiringItems.reduce(
    (sum, item) => sum + (item.freshness === "URGENT" ? URGENT_BONUS : USE_SOON_BONUS),
    0,
  );
  const expiringByDate = [...expiringItems].sort((a, b) => a.daysLeft - b.daysLeft);

  return {
    recipe: {
      id: recipe.id,
      slug: recipe.slug,
      title: recipe.title,
      description: recipe.description,
      imagePath: recipe.imagePath,
      cookingMinutes: recipe.cookingMinutes,
      servings: recipe.servings,
      isVegetarian: recipe.isVegetarian,
    },
    have,
    missing,
    matchPercent,
    usesExpiring: expiringByDate.map((item) => item.name),
    reason: buildReason(
      expiringByDate.map((item) => ({ itemName: item.name, daysLeft: item.daysLeft })),
      haveRequiredCount,
      required.length,
    ),
    score: matchPercent + bonus,
  };
}

/** Rule 5. */
export function compareRecommendations(a: RecipeRecommendation, b: RecipeRecommendation): number {
  return (
    b.score - a.score ||
    a.missing.length - b.missing.length ||
    a.recipe.cookingMinutes - b.recipe.cookingMinutes ||
    a.recipe.title.localeCompare(b.recipe.title)
  );
}

/** Does a recipe pass the diet and cooking-time filters? */
export function passesFilters(
  recipe: { isVegetarian: boolean; cookingMinutes: number },
  filters: RecommendationFilters,
): boolean {
  if (filters.diet === "VEG" && !recipe.isVegetarian) return false;
  if (filters.diet === "NON_VEG" && recipe.isVegetarian) return false;
  if (filters.maxMinutes !== undefined && recipe.cookingMinutes > filters.maxMinutes) return false;
  return true;
}

/** Filter, match and rank every recipe. */
export function recommend(
  recipes: MatcherRecipe[],
  items: MatcherItem[],
  filters: RecommendationFilters = {},
): RecipeRecommendation[] {
  const ranked = recipes
    .filter((recipe) => passesFilters(recipe, filters))
    .map((recipe) => matchRecipe(recipe, items))
    .filter((match): match is RecipeRecommendation => match !== null)
    .sort(compareRecommendations);
  return filters.limit !== undefined ? ranked.slice(0, filters.limit) : ranked;
}
