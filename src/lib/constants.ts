// The fixed lists used across the app. SQLite has no enum type, so these
// arrays are the single source of truth; Zod schemas are built from them.

export const CATEGORIES = [
  "FRUITS",
  "VEGETABLES",
  "DAIRY",
  "MEAT",
  "GRAINS",
  "SNACKS",
  "BEVERAGES",
  "OTHER",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  FRUITS: "Fruits",
  VEGETABLES: "Vegetables",
  DAIRY: "Dairy",
  MEAT: "Meat",
  GRAINS: "Grains",
  SNACKS: "Snacks",
  BEVERAGES: "Beverages",
  OTHER: "Other",
};

export const STORAGE_LOCATIONS = ["REFRIGERATOR", "FREEZER", "PANTRY"] as const;
export type StorageLocation = (typeof STORAGE_LOCATIONS)[number];

export const STORAGE_LABELS: Record<StorageLocation, string> = {
  REFRIGERATOR: "Refrigerator",
  FREEZER: "Freezer",
  PANTRY: "Pantry",
};

export const UNITS = ["pcs", "g", "kg", "ml", "L", "pack", "dozen", "bunch"] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABELS: Record<Unit, string> = {
  pcs: "pieces",
  g: "grams",
  kg: "kilograms",
  ml: "millilitres",
  L: "litres",
  pack: "packs",
  dozen: "dozen",
  bunch: "bunches",
};

export const ITEM_STATUSES = ["ACTIVE", "FINISHED"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const WASTE_REASONS = ["EXPIRED", "SPOILED", "EXCESS_PURCHASE", "OTHER"] as const;
export type WasteReason = (typeof WASTE_REASONS)[number];

export const WASTE_REASON_LABELS: Record<WasteReason, string> = {
  EXPIRED: "Expired",
  SPOILED: "Spoiled",
  EXCESS_PURCHASE: "Excess purchase",
  OTHER: "Other",
};

export const NOTIFICATION_TYPES = ["D7", "D3", "D1", "D0", "EXPIRED"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const SHOPPING_STATUSES = ["PENDING", "PURCHASED"] as const;
export type ShoppingStatus = (typeof SHOPPING_STATUSES)[number];

export const SHOPPING_SOURCES = ["MANUAL", "SUGGESTED"] as const;
export type ShoppingSource = (typeof SHOPPING_SOURCES)[number];

export const POINT_REASONS = [
  "ITEM_ADDED",
  "CONSUMED_BEFORE_EXPIRY",
  "RESCUE_BONUS",
  "ZERO_WASTE_WEEK",
  "ACHIEVEMENT",
] as const;
export type PointReason = (typeof POINT_REASONS)[number];

export const ACHIEVEMENT_CODES = [
  "FIRST_FOOD_RESCUE",
  "WASTE_WARRIOR",
  "SMART_SHOPPER",
  "FRESHNESS_CHAMPION",
  "ZERO_WASTE_WEEK",
] as const;
export type AchievementCode = (typeof ACHIEVEMENT_CODES)[number];

// Limits used by validation.
export const LIMITS = {
  nameMax: 80,
  notesMax: 500,
  quantityMax: 100_000,
  priceMax: 1_000_000,
  passwordMin: 8,
  passwordMax: 72, // bcrypt only reads the first 72 bytes
  bodyBytesMax: 100_000, // the largest request body the API will read (about 100 KB)
} as const;

export const APP_NAME = "gudfood.";
export const APP_TAGLINE = "Good food. Less waste.";
