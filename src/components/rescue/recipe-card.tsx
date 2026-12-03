import { Check, Clock, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { RecipeRecommendation, RecipeSummary } from "@/server/rescue/recommend";
import { VegMark } from "./veg-mark";

// The recipe cards on the Rescue page.
//   <RecommendationCard>: a recommended recipe, with the "why" line and the
//                         ingredients you have and are missing.
//   <RecipeTile>:         a plain recipe for the "All recipes" section.
// Both link to /rescue/<slug>.

const MAX_CHIPS = 4;

function Photo({ recipe, priority = false }: { recipe: RecipeSummary; priority?: boolean }) {
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-oat/55">
      <Image
        src={recipe.imagePath}
        alt={recipe.title}
        fill
        sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, 100vw"
        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        priority={priority}
      />
    </div>
  );
}

function MetaRow({ recipe }: { recipe: RecipeSummary }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1">
        <Clock className="size-3.5" aria-hidden="true" />
        {recipe.cookingMinutes} min
      </span>
      <span className="inline-flex items-center gap-1">
        <Users className="size-3.5" aria-hidden="true" />
        Serves {recipe.servings}
      </span>
    </p>
  );
}

export function RecommendationCard({
  match,
  priority = false,
}: {
  match: RecipeRecommendation;
  priority?: boolean;
}) {
  const { recipe } = match;
  const haveShown = match.have.slice(0, MAX_CHIPS);
  const haveHidden = match.have.length - haveShown.length;
  const missingShown = match.missing.slice(0, MAX_CHIPS);
  const missingHidden = match.missing.length - missingShown.length;
  return (
    <Link
      href={`/rescue/${recipe.slug}`}
      data-testid="recommendation-card"
      className="surface lift group flex h-full flex-col overflow-hidden rounded-3xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Photo recipe={recipe} priority={priority} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg leading-snug">{recipe.title}</h3>
          <VegMark isVegetarian={recipe.isVegetarian} className="mt-1" />
        </div>
        <MetaRow recipe={recipe} />
        <p className="text-sm leading-relaxed" data-testid="recommendation-reason">
          {match.reason}
        </p>
        <ul className="mt-auto flex flex-wrap gap-1.5" aria-label="Ingredients">
          {haveShown.map((h) => (
            <li
              key={h.ingredient}
              className="inline-flex items-center gap-1 rounded-full bg-sage px-2.5 py-1 text-xs font-medium text-forest"
            >
              <Check className="size-3" aria-hidden="true" />
              <span className="sr-only">Have: </span>
              {h.ingredient}
            </li>
          ))}
          {haveHidden > 0 ? (
            <li className="rounded-full bg-sage px-2.5 py-1 text-xs font-medium text-forest">+{haveHidden} more</li>
          ) : null}
          {missingShown.map((name) => (
            <li
              key={name}
              className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground"
            >
              <span className="sr-only">Missing: </span>
              {name}
            </li>
          ))}
          {missingHidden > 0 ? (
            <li className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground">
              +{missingHidden} more
            </li>
          ) : null}
        </ul>
      </div>
    </Link>
  );
}

export function RecipeTile({ recipe }: { recipe: RecipeSummary }) {
  return (
    <Link
      href={`/rescue/${recipe.slug}`}
      data-testid="recipe-tile"
      className="surface lift group flex h-full flex-col overflow-hidden rounded-3xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Photo recipe={recipe} />
      <div className="flex flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base leading-snug">{recipe.title}</h3>
          <VegMark isVegetarian={recipe.isVegetarian} className="mt-0.5" />
        </div>
        <MetaRow recipe={recipe} />
      </div>
    </Link>
  );
}
