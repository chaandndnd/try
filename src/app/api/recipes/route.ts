import { apiRoute, readQuery } from "@/lib/api";
import { filtersQuerySchema, toRecommendationFilters } from "@/server/rescue/filters";
import { getRecommendations, listRecipes } from "@/server/rescue/recommend";

// GET /api/recipes?diet=ALL|VEG|NON_VEG&time=any|15|30|45
// -> { data: { recommendations: RecipeRecommendation[], recipes: RecipeSummary[] } }
// recommendations: ranked for the signed-in user's inventory; recipes: all recipes A to Z.
export const GET = apiRoute(async ({ req, user }) => {
  const filters = toRecommendationFilters(readQuery(req, filtersQuerySchema));
  const [recommendations, recipes] = await Promise.all([
    getRecommendations(user.id, filters),
    listRecipes(user.id, filters),
  ]);
  return { recommendations, recipes };
});
