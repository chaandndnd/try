// The Rescue page filters as they appear in the URL: ?diet=VEG&time=30.
//
// One schema is used by the page (which falls back to "no filter" when the
// URL has something odd) and by GET /api/recipes (which answers 400 instead).

import { z } from "zod";
import type { RecommendationFilters } from "./recommend";

export const DIET_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "VEG", label: "Vegetarian" },
  { value: "NON_VEG", label: "Non-vegetarian" },
] as const;

export const TIME_OPTIONS = [
  { value: "any", label: "Any time" },
  { value: "15", label: "Up to 15 min" },
  { value: "30", label: "Up to 30 min" },
  { value: "45", label: "Up to 45 min" },
] as const;

export const filtersQuerySchema = z.object({
  diet: z.enum(["ALL", "VEG", "NON_VEG"]).default("ALL"),
  time: z.enum(["any", "15", "30", "45"]).default("any"),
});

export type FiltersQuery = z.infer<typeof filtersQuerySchema>;

/** For the page: a bad or missing value becomes the default instead of an error. */
export function parseFiltersLeniently(raw: Record<string, string | string[] | undefined>): FiltersQuery {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const result = filtersQuerySchema.safeParse({ diet: first(raw.diet), time: first(raw.time) });
  return result.success ? result.data : { diet: "ALL", time: "any" };
}

/** URL values -> the filters the service functions take. */
export function toRecommendationFilters(query: FiltersQuery): RecommendationFilters {
  return {
    diet: query.diet,
    maxMinutes: query.time === "any" ? undefined : Number(query.time),
  };
}
