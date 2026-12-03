import type { Category } from "./constants";

// Which photo to show for a food item.
//
// Users do not upload pictures. Instead the item's name is matched against a
// short list of keywords; if nothing matches, the item's category decides.
// A category with no photo falls back to an icon (see FoodImage).
//
// Every file listed here lives under public/images/ and is credited in
// public/images/CREDITS.md.

/**
 * keyword -> photo. A keyword matches when a word in the item's name STARTS
 * with it, so "banana" matches "Bananas" but "apple" does not match
 * "Pineapple". The first match wins, so the more specific entries come first
 * ("orange juice" must find juice before orange).
 */
export const FOOD_PHOTOS: { keywords: string[]; src: string }[] = [
  { keywords: ["juice", "squash", "sharbat"], src: "/images/food/juice.jpg" },
  { keywords: ["tea", "chai"], src: "/images/food/tea.jpg" },
  { keywords: ["milk"], src: "/images/food/milk.jpg" },
  { keywords: ["yogurt", "yoghurt", "curd", "dahi"], src: "/images/food/yogurt.jpg" },
  { keywords: ["paneer", "tofu"], src: "/images/food/paneer.jpg" },
  { keywords: ["cheese"], src: "/images/food/cheese.jpg" },
  { keywords: ["butter", "ghee"], src: "/images/food/butter.jpg" },
  { keywords: ["egg"], src: "/images/food/eggs.jpg" },
  { keywords: ["chicken"], src: "/images/food/chicken.jpg" },
  { keywords: ["banana"], src: "/images/food/banana.jpg" },
  { keywords: ["apple"], src: "/images/food/apple.jpg" },
  { keywords: ["orange", "mosambi", "tangerine"], src: "/images/food/orange.jpg" },
  { keywords: ["lemon", "lime"], src: "/images/food/lemon.jpg" },
  { keywords: ["grape"], src: "/images/food/grapes.jpg" },
  { keywords: ["mango"], src: "/images/food/mango.jpg" },
  { keywords: ["tomato"], src: "/images/food/tomato.jpg" },
  { keywords: ["onion"], src: "/images/food/onion.jpg" },
  { keywords: ["potato", "aloo"], src: "/images/food/potato.jpg" },
  { keywords: ["spinach", "palak"], src: "/images/food/spinach.jpg" },
  { keywords: ["carrot"], src: "/images/food/carrot.jpg" },
  { keywords: ["capsicum", "pepper"], src: "/images/food/capsicum.jpg" },
  { keywords: ["cucumber"], src: "/images/food/cucumber.jpg" },
  { keywords: ["bread", "bun", "pav", "toast"], src: "/images/food/bread.jpg" },
  { keywords: ["rice"], src: "/images/food/rice.jpg" },
  { keywords: ["pasta", "penne", "macaroni", "spaghetti", "noodle"], src: "/images/food/pasta.jpg" },
  { keywords: ["biscuit", "cracker", "cookie"], src: "/images/food/crackers.jpg" },
];

/** category -> photo, used when no keyword matches. OTHER has none (icon). */
export const CATEGORY_PHOTOS: Partial<Record<Category, string>> = {
  FRUITS: "/images/food/apple.jpg",
  VEGETABLES: "/images/food/capsicum.jpg",
  DAIRY: "/images/food/cheese.jpg",
  MEAT: "/images/food/chicken.jpg",
  GRAINS: "/images/food/bread.jpg",
  SNACKS: "/images/food/crackers.jpg",
  BEVERAGES: "/images/food/juice.jpg",
};

/** Large photos used by the landing and sign-in pages. */
export const BRAND_PHOTOS: { hero?: string; auth?: string } = {
  hero: "/images/brand/hero.jpg",
  auth: "/images/brand/auth.jpg",
};

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function photoForFood(name: string, category?: string): string | null {
  const lower = name.toLowerCase();
  for (const photo of FOOD_PHOTOS) {
    const matches = photo.keywords.some((keyword) => new RegExp(`\\b${escapeRegExp(keyword)}`).test(lower));
    if (matches) return photo.src;
  }
  if (category && category in CATEGORY_PHOTOS) {
    return CATEGORY_PHOTOS[category as Category] ?? null;
  }
  return null;
}
