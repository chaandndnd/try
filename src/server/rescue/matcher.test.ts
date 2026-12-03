// AC-22 and the matching rules, tested on the pure matcher with fixed
// inventories and a small fixed recipe list. No database.

import { describe, expect, it } from "vitest";
import { freshnessFromDaysLeft } from "@/lib/freshness";
import {
  buildReason,
  matchRecipe,
  nameMatchesKeyword,
  recommend,
  type MatcherItem,
  type MatcherRecipe,
} from "./matcher";

function item(name: string, daysLeft: number, extra: Partial<MatcherItem> = {}): MatcherItem {
  return {
    id: `id-${name}-${daysLeft}`,
    name,
    quantity: 1,
    status: "ACTIVE",
    daysLeft,
    freshness: freshnessFromDaysLeft(daysLeft),
    ...extra,
  };
}

function recipe(slug: string, ingredients: [string, string[], boolean?][], minutes = 10, veg = true): MatcherRecipe {
  return {
    id: slug,
    slug,
    title: slug,
    description: "",
    imagePath: `/images/recipes/${slug}.jpg`,
    cookingMinutes: minutes,
    servings: 2,
    isVegetarian: veg,
    ingredients: ingredients.map(([name, matchKeywords, isOptional]) => ({
      name,
      matchKeywords,
      isOptional: isOptional ?? false,
    })),
  };
}

const shake = recipe("shake", [["Banana", ["banana"]], ["Milk", ["milk"]], ["Sugar", ["sugar"], true]], 5);
const rice = recipe("rice", [["Rice", ["rice"]], ["Curd", ["curd"]], ["Salt", ["salt"], true]], 15);

describe("word matching", () => {
  it.each([
    ["Tomatoes", "tomato", true],
    ["Amul Milk 1L", "milk", true],
    ["MILK", "milk", true],
    ["Eggs", "egg", true],
    ["Milkshake", "milk", false],
    ["Buttermilk", "milk", false],
    ["Coconut milk", "coconut", true],
    ["Rice", "ice", false],
  ])("%s vs %s -> %s", (name, keyword, expected) => {
    expect(nameMatchesKeyword(name, keyword)).toBe(expected);
  });
});

describe("matchRecipe", () => {
  it("lists what the user has and what is missing, optional items never missing", () => {
    const match = matchRecipe(shake, [item("Milk", 1)])!;
    expect(match.have.map((h) => h.ingredient)).toEqual(["Milk"]);
    expect(match.missing).toEqual(["Banana"]);
    expect(match.matchPercent).toBe(50);
  });

  it("returns null when no required ingredient is in stock", () => {
    expect(matchRecipe(shake, [item("Sugar", 100)])).toBeNull();
  });

  it("adds 25 per Urgent item and 10 per Use Soon item", () => {
    const match = matchRecipe(shake, [item("Milk", 1), item("Banana", 4)])!;
    expect(match.matchPercent).toBe(100);
    expect(match.score).toBe(100 + 25 + 10);
    expect(match.usesExpiring).toEqual(["Milk", "Banana"]);
  });

  it("gives no bonus to Fresh items", () => {
    expect(matchRecipe(shake, [item("Milk", 20)])!.score).toBe(50);
  });

  it("uses the item that expires first when two items match", () => {
    const match = matchRecipe(shake, [item("Milk (new)", 9), item("Milk (old)", 1)])!;
    expect(match.have[0].itemName).toBe("Milk (old)");
  });
});

describe("the reason line", () => {
  it("names expiring items and gives the count", () => {
    const match = matchRecipe(shake, [item("Milk", 1), item("Bananas", 3)])!;
    expect(match.reason).toBe("Uses your Milk (expires tomorrow) and Bananas (3 days left). You have 2 of 2 ingredients.");
  });

  it("falls back to the count when nothing is expiring", () => {
    expect(matchRecipe(shake, [item("Milk", 20)])!.reason).toBe("You already have 1 of 2 ingredients.");
  });

  it("says 'expires today' for 0 days", () => {
    expect(buildReason([{ itemName: "Milk", daysLeft: 0 }], 1, 2)).toContain("Milk (expires today)");
  });
});

describe("recommend (AC-22 ranking, AC-23 unusable items)", () => {
  it("ranks the recipe using the expiring item first", () => {
    const items = [item("Milk", 1), item("Rice", 30), item("Curd", 30)];
    const result = recommend([rice, shake], items);
    // rice: 100 match, no bonus = 100.  shake: 50 + 25 = 75.
    expect(result.map((r) => r.recipe.slug)).toEqual(["rice", "shake"]);
    const urgentFirst = recommend([rice, shake], [item("Milk", 1), item("Banana", 1), item("Rice", 30)]);
    expect(urgentFirst[0].recipe.slug).toBe("shake");
  });

  it("breaks ties by fewer missing, then shorter cooking time", () => {
    const a = recipe("a", [["Milk", ["milk"]], ["Egg", ["egg"]]], 20);
    const b = recipe("b", [["Milk", ["milk"]], ["Egg", ["egg"]]], 10);
    const c = recipe("c", [["Milk", ["milk"]]], 30); // 100%, no missing
    const items = [item("Milk", 20)];
    // a, b: 50 pts; c: 100 pts
    expect(recommend([a, b, c], items).map((r) => r.recipe.slug)).toEqual(["c", "b", "a"]);
    const sameScore = recommend([a, b], items);
    expect(sameScore.map((r) => r.recipe.slug)).toEqual(["b", "a"]);
  });

  it("ignores expired, finished and zero-quantity items", () => {
    const items = [
      item("Milk", -1),
      item("Banana", 3, { status: "FINISHED" }),
      item("Rice", 3, { quantity: 0 }),
    ];
    expect(recommend([shake, rice], items)).toEqual([]);
  });

  it("filters by diet and cooking time", () => {
    const egg = recipe("egg", [["Egg", ["egg"]]], 10, false);
    const items = [item("Eggs", 5), item("Milk", 5), item("Banana", 5)];
    expect(recommend([egg, shake], items, { diet: "VEG" }).map((r) => r.recipe.slug)).toEqual(["shake"]);
    expect(recommend([egg, shake], items, { diet: "NON_VEG" }).map((r) => r.recipe.slug)).toEqual(["egg"]);
    expect(recommend([egg, shake], items, { diet: "ALL" })).toHaveLength(2);
    expect(recommend([egg, shake], items, { maxMinutes: 5 }).map((r) => r.recipe.slug)).toEqual(["shake"]);
  });

  it("applies the limit after ranking", () => {
    const items = [item("Milk", 1), item("Rice", 30)];
    expect(recommend([shake, rice], items, { limit: 1 })).toHaveLength(1);
  });
});
