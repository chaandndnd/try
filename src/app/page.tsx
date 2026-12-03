import {
  ArrowRight,
  Bell,
  ChartColumn,
  ChefHat,
  Leaf,
  Refrigerator,
  ShoppingBasket,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { FoodImage } from "@/components/shared/food-image";
import { FreshnessBadge } from "@/components/shared/freshness-badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { APP_TAGLINE } from "@/lib/constants";
import { BRAND_PHOTOS } from "@/lib/food-images";
import { FRESHNESS_DISCLAIMER, FRESHNESS_LEVELS, FRESHNESS_META } from "@/lib/freshness";

// The public landing page.

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Refrigerator,
    title: "One list for the whole kitchen",
    text: "Fridge, freezer and pantry in one place, with quantities, prices and the date on the pack.",
  },
  {
    icon: Bell,
    title: "Reminders before the date",
    text: "A nudge at 7 days, 3 days, 1 day and on the day, so nothing is forgotten at the back of the shelf.",
  },
  {
    icon: ChefHat,
    title: "Rescue My Food",
    text: "Recipes picked from what you already have, starting with whatever needs using first.",
  },
  {
    icon: ShoppingBasket,
    title: "A shopping list that checks your shelves",
    text: "It warns you before you buy something you already have, and suggests what is running low.",
  },
  {
    icon: Leaf,
    title: "Eco points and achievements",
    text: "Earn points for eating food in time and for zero-waste weeks. Every point is traceable.",
  },
  {
    icon: ChartColumn,
    title: "See the difference",
    text: "Charts of what you ate, what you wasted and an estimate of the money you saved.",
  },
];

const STEPS = [
  { title: "Add what you buy", text: "Name, quantity, price and the expiry date. It takes a few seconds per item." },
  { title: "Let gudfood. watch the dates", text: "Each item gets a freshness label that updates every day." },
  { title: "Use it, and record it", text: "Cook from the suggestions, mark food as eaten, and watch your score climb." },
];

const SHELF = [
  { name: "Milk", category: "DAIRY" },
  { name: "Bananas", category: "FRUITS" },
  { name: "Tomatoes", category: "VEGETABLES" },
  { name: "Eggs", category: "MEAT" },
  { name: "Bread", category: "GRAINS" },
  { name: "Spinach", category: "VEGETABLES" },
];

export default async function LandingPage() {
  const user = await getCurrentUser();
  const primaryHref = user ? "/dashboard" : "/register";
  const primaryLabel = user ? "Open your dashboard" : "Start tracking";

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-forest focus:px-4 focus:py-2 focus:text-cream"
      >
        Skip to content
      </a>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <Logo />
        <nav aria-label="Account" className="flex items-center gap-2">
          {user ? (
            <Button asChild>
              <Link href="/dashboard">Dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild>
                <Link href="/register">Get started</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <main id="main" className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-8 pb-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-14 lg:pb-28">
          <div>
            <p className="eyebrow mb-5">{APP_TAGLINE}</p>
            <h1 className="text-5xl leading-[1.04] text-balance sm:text-6xl lg:text-[4.25rem]">
              Eat what you buy. <span className="text-forest italic">Waste less of it.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              gudfood. keeps track of the food in your kitchen, reminds you before it expires and suggests what to
              cook with it. Less in the bin, more on the plate.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href={primaryHref}>
                  {primaryLabel}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              {user ? null : (
                <Button asChild size="lg" variant="outline">
                  <Link href="/login">I have an account</Link>
                </Button>
              )}
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              Free, private and local. Your data never leaves this computer.
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2.5rem] bg-sage shadow-lift sm:aspect-[5/5] lg:aspect-[4/5]">
              {BRAND_PHOTOS.hero ? (
                <Image
                  src={BRAND_PHOTOS.hero}
                  alt="Fresh vegetables and fruit"
                  fill
                  priority
                  sizes="(min-width: 1024px) 45vw, 90vw"
                  className="object-cover"
                />
              ) : null}
            </div>
            {/* The freshness key: real product rules, not sample data. */}
            <div className="surface absolute -bottom-8 left-4 w-[17rem] max-w-[calc(100%-2rem)] p-4 sm:-left-8">
              <p className="mb-3 text-sm font-semibold">Freshness at a glance</p>
              <ul className="flex flex-col gap-2">
                {FRESHNESS_LEVELS.map((level) => (
                  <li key={level} className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <FreshnessBadge freshness={level} />
                    <span className="text-right">{FRESHNESS_META[level].hint.replace(" to the expiry date", "")}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Shelf strip */}
        <section aria-label="Examples of food you can track" className="border-y border-border/70 bg-paper">
          <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-4">
              {SHELF.map((food) => (
                <li key={food.name} className="rounded-3xl border border-border/70 bg-card p-2">
                  <FoodImage name={food.name} category={food.category} className="aspect-square w-full rounded-2xl" />
                  <p className="py-2 text-center text-sm font-medium">{food.name}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-2xl">
            <p className="eyebrow mb-3">What it does</p>
            <h2 className="text-4xl leading-tight text-balance sm:text-5xl">
              Everything between the shopping bag and the plate.
            </h2>
          </div>
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="rounded-3xl border border-ink/15 bg-card/60 p-6">
                <span className="mb-5 flex size-11 items-center justify-center rounded-full bg-sage text-forest">
                  <feature.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="text-xl leading-snug">{feature.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{feature.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section className="bg-forest text-cream">
          <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-24">
            <p className="mb-3 text-xs font-semibold tracking-[0.14em] text-oat uppercase">How it works</p>
            <h2 className="max-w-2xl text-4xl leading-tight text-balance sm:text-5xl">Three small habits.</h2>
            <ol className="mt-12 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="font-heading text-5xl text-oat">{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="mt-4 text-2xl">{step.title}</h3>
                  <p className="mt-2 leading-relaxed text-cream/80">{step.text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-14">
              <Button asChild size="lg" className="bg-cream text-forest hover:bg-white">
                <Link href={primaryHref}>
                  {primaryLabel}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div>
            <Logo size="sm" />
            <p className="mt-2 text-sm text-muted-foreground">{APP_TAGLINE} A college semester project.</p>
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
            {FRESHNESS_DISCLAIMER} Savings and scores are estimates based on what you record. Photo credits are
            listed in <span className="font-medium">public/images/CREDITS.md</span>.
          </p>
        </div>
      </footer>
    </div>
  );
}
