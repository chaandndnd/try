import {
  ArrowRight,
  BellOff,
  CalendarClock,
  ChartColumn,
  ChefHat,
  Clock,
  History,
  IndianRupee,
  Leaf,
  Plus,
  Refrigerator,
  TriangleAlert,
  Utensils,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivityList } from "@/components/insights/activity-list";
import { EatenVsWastedChart } from "@/components/insights/eaten-vs-wasted-chart";
import { ExpiryTimeline } from "@/components/insights/expiry-timeline";
import { RemindersPreview } from "@/components/insights/reminders-preview";
import { ScoreCard } from "@/components/insights/score-card";
import { RecommendationCard } from "@/components/rescue/recipe-card";
import { EmptyState } from "@/components/shared/empty-state";
import { FoodTile } from "@/components/shared/food-tile";
import { FreshnessBadge } from "@/components/shared/freshness-badge";
import { PageHeader } from "@/components/shared/page-header";
import { SafetyNote } from "@/components/shared/safety-note";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { describeDaysLeft } from "@/lib/dates";
import { formatInr } from "@/lib/format";
import { getRecentActivity } from "@/server/insights/activity";
import { getDashboardCharts } from "@/server/insights/charts";
import { getUnreadReminders } from "@/server/insights/reminders";
import { refreshRewards } from "@/server/insights/rewards";
import { getDashboardStats } from "@/server/insights/stats";
import { getRecommendations } from "@/server/rescue/recommend";
import { getActiveItems } from "@/server/shared/inventory";

export const metadata: Metadata = { title: "Dashboard" };

// The Dashboard: seven numbers and seven sections, all read from the
// signed-in user's own records. Nothing on this page is stored or made up;
// a section with no records shows an empty state instead.
//
//   Numbers   src/server/insights/stats.ts
//   Charts    src/server/insights/charts.ts
//   Activity  src/server/insights/activity.ts

const USE_FIRST_COUNT = 6;

/** The small "see more" link in a section's top-right corner. */
function SectionLink({ href, children }: { href: string; children: string }) {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link href={href}>
        {children}
        <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();

  // Pay any zero-waste week or achievement that has become due, so the
  // numbers below already include it.
  await refreshRewards(user.id);

  const [stats, items, charts, activity, reminders, recipes] = await Promise.all([
    getDashboardStats(user.id),
    getActiveItems(user.id),
    getDashboardCharts(user.id),
    getRecentActivity(user.id),
    getUnreadReminders(user.id),
    getRecommendations(user.id, { limit: 3 }),
  ]);
  const useFirst = items.filter((item) => item.freshness !== "EXPIRED").slice(0, USE_FIRST_COUNT);

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={`Hello, ${user.name.split(" ")[0]}`}
        description="Here is what your kitchen looks like today."
        actions={
          <Button asChild>
            <Link href="/inventory/new">
              <Plus aria-hidden="true" />
              Quick add food
            </Link>
          </Button>
        }
      />

      {/* The seven numbers. */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="dashboard-stats">
        <StatCard label="Total food items" value={stats.totalItems} icon={Refrigerator} tone="forest" hint="In your kitchen now" />
        <StatCard label="Expiring soon" value={stats.expiringSoon} icon={Clock} hint="Urgent or Use Soon, within 7 days" />
        <StatCard label="Expired" value={stats.expired} icon={TriangleAlert} tone="alert" hint="Past the expiry date" />
        <StatCard label="Food consumed" value={stats.consumedCount} icon={Utensils} hint={`${stats.consumedThisWeek} this week`} />
        <StatCard
          label="Estimated money saved"
          value={formatInr(stats.moneySavedInr)}
          icon={IndianRupee}
          tone="oat"
          hint={`${formatInr(stats.moneySavedThisMonthInr)} this month`}
        />
        <StatCard label="Eco points" value={stats.ecoPoints} icon={Leaf} hint="Earned from your own records" />
        <div className="col-span-2">
          <ScoreCard score={stats.rescueScore} />
        </div>
      </div>

      <SectionCard
        title="Use these first"
        description="Closest to their expiry date."
        action={<SectionLink href="/inventory">Inventory</SectionLink>}
        className="mt-6"
      >
        {useFirst.length === 0 ? (
          <EmptyState
            icon={Refrigerator}
            title="Nothing to use up yet"
            description="Add the food you buy and the items closest to their expiry date show up here."
            action={
              <Button asChild>
                <Link href="/inventory/new">
                  <Plus aria-hidden="true" />
                  Add your first item
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {useFirst.map((item) => (
                <li key={item.id}>
                  <FoodTile
                    name={item.name}
                    category={item.category}
                    caption={describeDaysLeft(item.daysLeft)}
                    badge={<FreshnessBadge freshness={item.freshness} />}
                    href={`/inventory/${item.id}`}
                  />
                </li>
              ))}
            </ul>
            <SafetyNote className="mt-5" />
          </>
        )}
      </SectionCard>

      {/* items-start: each card is as tall as its own content, not as tall as its neighbour. */}
      <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <SectionCard
          title="Expiry timeline"
          description="What reaches its expiry date in the next 14 days."
          className="lg:col-span-2"
        >
          {charts.expiryTimeline.hasData ? (
            <ExpiryTimeline days={charts.expiryTimeline.data} />
          ) : (
            <EmptyState
              icon={CalendarClock}
              title="Nothing due in the next 14 days"
              description="Items appear on the day of their expiry date."
            />
          )}
        </SectionCard>

        <SectionCard
          title="Reminders"
          description="Newest unread."
          action={<SectionLink href="/notifications">View all</SectionLink>}
        >
          {reminders.length === 0 ? (
            <EmptyState
              icon={BellOff}
              title="No new reminders"
              description="You will be reminded here as expiry dates get close."
              className="py-8"
            />
          ) : (
            <RemindersPreview reminders={reminders} />
          )}
        </SectionCard>
      </div>

      <section className="mt-6" aria-labelledby="rescue-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 id="rescue-heading" className="text-xl leading-snug">
              Rescue My Food
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Recipes that use what is closest to its expiry date.</p>
          </div>
          <SectionLink href="/rescue">All recipes</SectionLink>
        </div>
        {recipes.length === 0 ? (
          <div className="surface">
            <EmptyState
              icon={ChefHat}
              title="No recipe ideas yet"
              description="Add a few items and the recipes that use them up appear here."
              action={
                <Button asChild variant="outline">
                  <Link href="/rescue">Browse recipes</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recipes.map((match) => (
              <li key={match.recipe.id}>
                <RecommendationCard match={match} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* items-start: each card is as tall as its own content, not as tall as its neighbour. */}
      <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <SectionCard
          title="Eaten and wasted"
          description="Items' worth per week, last 8 weeks. One whole item counts as 1."
          action={<SectionLink href="/analytics">Analytics</SectionLink>}
          className="lg:col-span-2"
        >
          {charts.eatenVsWasted.hasData ? (
            <EatenVsWastedChart data={charts.eatenVsWasted.data} />
          ) : (
            <EmptyState
              icon={ChartColumn}
              title="No history yet"
              description="Record what you eat or throw away and this chart fills in week by week."
            />
          )}
        </SectionCard>

        <SectionCard title="Recent activity" description="The latest things you recorded.">
          {activity.length === 0 ? (
            <EmptyState
              icon={History}
              title="Nothing recorded yet"
              description="Adding, eating and wasting food all show up here."
              className="py-8"
            />
          ) : (
            <ActivityList entries={activity} />
          )}
        </SectionCard>
      </div>
    </>
  );
}
