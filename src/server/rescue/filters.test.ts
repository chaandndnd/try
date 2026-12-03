// AC-24: the URL filters (?diet=…&time=…) turn into the right service filters,
// and an odd URL falls back to "no filter" instead of breaking the page.

import { describe, expect, it } from "vitest";
import { filtersQuerySchema, parseFiltersLeniently, toRecommendationFilters } from "./filters";

describe("Rescue URL filters", () => {
  it("defaults to all diets and any time", () => {
    expect(parseFiltersLeniently({})).toEqual({ diet: "ALL", time: "any" });
  });

  it("reads diet and time", () => {
    const query = parseFiltersLeniently({ diet: "VEG", time: "30" });
    expect(toRecommendationFilters(query)).toEqual({ diet: "VEG", maxMinutes: 30 });
  });

  it("'any' time means no maximum", () => {
    expect(toRecommendationFilters({ diet: "NON_VEG", time: "any" }).maxMinutes).toBeUndefined();
  });

  it("falls back to defaults for nonsense on the page", () => {
    expect(parseFiltersLeniently({ diet: "VEGAN??", time: "999" })).toEqual({ diet: "ALL", time: "any" });
  });

  it("takes the first value when a parameter is repeated", () => {
    expect(parseFiltersLeniently({ diet: ["VEG", "NON_VEG"] }).diet).toBe("VEG");
  });

  it("is strict for the API: nonsense is rejected", () => {
    expect(filtersQuerySchema.safeParse({ diet: "VEGAN" }).success).toBe(false);
    expect(filtersQuerySchema.safeParse({ time: "20" }).success).toBe(false);
  });
});
