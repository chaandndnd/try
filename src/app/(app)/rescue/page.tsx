import { ChefHat, Refrigerator, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RecipeTile, RecommendationCard } from "@/components/rescue/recipe-card";
import { RescueFilters } from "@/components/rescue/rescue-filters";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SafetyNote } from "@/components/shared/safety-note";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { parseFiltersLeniently, toRecommendationFilters } from "@/server/rescue/filters";
import { getRecommendations, listRecipes } from "@/server/rescue/recommend";

export const metadata: Metadata = { title: "Rescue My Food" };

// Rescue My Food: recipes ranked by what is in the user's kitchen, expiring
// items first, then every recipe to browse. Filters live in the URL
// (?diet=VEG&time=30) and are read here on the server.
export default async function RescuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const query = parseFiltersLeniently(await searchParams);
  const filters = toRecommendationFilters(query);
  const [recommendations, recipes] = await Promise.all([
    getRecommendations(user.id, filters),
    listRecipes(user.id, filters),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Rescue My Food"
        title="Cook what you already have"
        description="Recipes ranked by what is in your kitchen, with the items closest to their expiry date first."
      />
      <RescueFilters query={query} />

      <section className="mt-8" aria-labelledby="recommended-heading">
        <h2 id="recommended-heading" className="mb-4 text-xl">
          Recommended for you
        </h2>
        {recommendations.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recommendations.map((match, index) => (
              <li key={match.recipe.id}>
                <RecommendationCard match={match} priority={index < 3} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="surface">
            <NoRecommendations hasFilters={query.diet !== "ALL" || query.time !== "any"} />
          </div>
        )}
        <SafetyNote className="mt-6" />
      </section>

      <section className="mt-12" aria-labelledby="all-heading">
        <h2 id="all-heading" className="mb-4 text-xl">
          All recipes
        </h2>
        {recipes.length > 0 ? (
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <RecipeTile recipe={recipe} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="surface">
            <EmptyState
              icon={SearchX}
              title="No recipes match these filters"
              description="Try a longer cooking time or a different diet."
              action={
                <Button asChild variant="outline">
                  <Link href="/rescue">Clear filters</Link>
                </Button>
              }
            />
          </div>
        )}
      </section>
    </>
  );
}

function NoRecommendations({ hasFilters }: { hasFilters: boolean }) {
  if (hasFilters) {
    return (
      <EmptyState
        icon={ChefHat}
        title="Nothing matches these filters yet"
        description="None of your items fit a recipe with these filters. Try clearing them, or browse all recipes below."
        action={
          <Button asChild variant="outline">
            <Link href="/rescue">Clear filters</Link>
          </Button>
        }
      />
    );
  }
  return (
    <EmptyState
      icon={Refrigerator}
      title="Add food to get recipe ideas"
      description="Once you have items that are not expired, recipes that use them show up here. Browse all recipes below in the meantime."
      action={
        <Button asChild>
          <Link href="/inventory/new">Add food</Link>
        </Button>
      }
    />
  );
}
