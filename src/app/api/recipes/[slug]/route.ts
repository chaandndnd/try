import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { getRecipeBySlug } from "@/server/rescue/recommend";

// A slug is lowercase letters, digits and hyphens, at most 80 characters.
const slugSchema = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

// GET /api/recipes/[slug]
// -> { data: RecipeDetail }: the recipe, each ingredient marked in stock or missing, the steps.
// 404 when the slug does not exist, and also when it is not a valid slug at all.
export const GET = apiRoute<{ slug: string }>(async ({ params, user }) => {
  const slug = slugSchema.safeParse(params.slug);
  if (!slug.success) throw notFound("Recipe");
  return getRecipeBySlug(user.id, slug.data);
});
