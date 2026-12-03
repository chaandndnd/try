import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_PHOTOS, CATEGORY_PHOTOS, FOOD_PHOTOS, photoForFood } from "@/lib/food-images";

describe("food photos", () => {
  it("picks a photo from the item name", () => {
    expect(photoForFood("Milk")).toBe("/images/food/milk.jpg");
    expect(photoForFood("Amul Milk 1L", "DAIRY")).toBe("/images/food/milk.jpg");
    expect(photoForFood("Bananas", "FRUITS")).toBe("/images/food/banana.jpg");
    expect(photoForFood("Orange juice", "BEVERAGES")).toBe("/images/food/juice.jpg");
  });

  it("matches the start of a word, not the middle", () => {
    expect(photoForFood("Pineapple", "FRUITS")).toBe("/images/food/apple.jpg"); // category photo, not a keyword hit
    expect(photoForFood("Pineapple")).toBeNull();
  });

  it("falls back to the category, then to nothing", () => {
    expect(photoForFood("Kiwi", "FRUITS")).toBe(CATEGORY_PHOTOS.FRUITS);
    expect(photoForFood("Batteries", "OTHER")).toBeNull();
    expect(photoForFood("Something")).toBeNull();
  });

  it("only points at files that exist", () => {
    const paths = [
      ...FOOD_PHOTOS.map((photo) => photo.src),
      ...Object.values(CATEGORY_PHOTOS),
      ...Object.values(BRAND_PHOTOS),
    ];
    for (const path of paths) {
      expect(existsSync(join(process.cwd(), "public", path)), path).toBe(true);
    }
  });
});
