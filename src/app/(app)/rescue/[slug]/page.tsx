import { ArrowLeft, Check, Clock, ShoppingBasket, Users } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VegMark } from "@/components/rescue/veg-mark";
import { FreshnessBadge } from "@/components/shared/freshness-badge";
import { SafetyNote } from "@/components/shared/safety-note";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { describeDaysLeft } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { getRecipeBySlug, type RecipeDetail } from "@/server/rescue/recommend";

// One recipe: photo, how long it takes, why it is suggested, the ingredients
// (marked in stock or missing for this user) and numbered steps.

export const metadata: Metadata = { title: "Recipe" };

async function loadRecipe(userId: string, slug: string): Promise<RecipeDetail> {
  try {
    return await getRecipeBySlug(userId, slug);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  }
}

export default async function RecipePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const { slug } = await params;
  const { recipe, ingredients, steps, match } = await loadRecipe(user.id, slug);
  const missingCount = ingredients.filter((i) => !i.isOptional && !i.inStock).length;

  return (
    <>
      <Link
        href="/rescue"
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Rescue My Food
      </Link>

      <div className="surface overflow-hidden rounded-3xl lg:grid lg:grid-cols-2">
        <div className="relative aspect-[4/3] w-full bg-oat/55 lg:aspect-auto lg:min-h-80">
          <Image
            src={recipe.imagePath}
            alt={recipe.title}
            fill
            sizes="(min-width: 1024px) 560px, 100vw"
            className="object-cover"
            priority
          />
        </div>
        <div className="flex flex-col justify-center gap-4 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <h1 className="text-3xl leading-tight text-balance sm:text-4xl">{recipe.title}</h1>
            <VegMark isVegetarian={recipe.isVegetarian} className="mt-2.5" />
          </div>
          <p className="leading-relaxed text-muted-foreground">{recipe.description}</p>
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" />
              {recipe.cookingMinutes} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4" aria-hidden="true" />
              Serves {recipe.servings}
            </span>
          </p>
          {match ? (
            <p className="rounded-2xl bg-sage/60 px-4 py-3 text-sm leading-relaxed text-forest" data-testid="recipe-reason">
              {match.reason}
            </p>
          ) : (
            <p className="rounded-2xl bg-oat/60 px-4 py-3 text-sm leading-relaxed" data-testid="recipe-reason">
              None of the main ingredients are in your kitchen right now.
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_3fr]">
        <SectionCard
          title="Ingredients"
          description={missingCount === 0 ? "You have all the main ingredients." : `${missingCount} main ingredient${missingCount === 1 ? "" : "s"} missing.`}
          action={
            missingCount > 0 ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/shopping">
                  <ShoppingBasket aria-hidden="true" />
                  Shopping list
                </Link>
              </Button>
            ) : null
          }
        >
          <ul className="divide-y divide-border" data-testid="ingredient-list">
            {ingredients.map((ingredient) => (
              <li key={ingredient.name} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {ingredient.name}
                    {ingredient.isOptional ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">optional</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{ingredient.amount}</p>
                </div>
                {ingredient.inStock ? (
                  <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-forest">
                      <Check className="size-3.5" aria-hidden="true" />
                      In stock
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {ingredient.inStock.itemName} · {describeDaysLeft(ingredient.inStock.daysLeft)}
                    </span>
                    <FreshnessBadge freshness={ingredient.inStock.freshness} />
                  </div>
                ) : (
                  <span className="shrink-0 text-xs font-medium text-terracotta-deep">
                    {ingredient.isOptional ? "Not in stock" : "Missing"}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <SafetyNote className="mt-5" />
        </SectionCard>

        <SectionCard title="Method">
          <ol className="space-y-5" data-testid="recipe-steps">
            {steps.map((text, index) => (
              <li key={index} className="flex gap-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <p className="pt-1 leading-relaxed">{text}</p>
              </li>
            ))}
          </ol>
        </SectionCard>
      </div>
    </>
  );
}
