import { apiRoute } from "@/lib/api";
import { getSuggestions } from "@/server/rescue/suggestions";

// GET /api/shopping/suggestions -> { data: { suggestions: Suggestion[] } }
// Low-stock and recently finished items, minus anything already on the list.
export const GET = apiRoute(async ({ user }) => {
  return { suggestions: await getSuggestions(user.id) };
});
