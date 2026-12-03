import { IndianRupee, Leaf, Plus, Sprout, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AchievementCard } from "@/components/insights/achievement-card";
import { PointsHistory } from "@/components/insights/points-history";
import { ScoreBreakdown } from "@/components/insights/score-breakdown";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatInr, pluralize } from "@/lib/format";
import { getAchievements } from "@/server/insights/achievements";
import { getPointsSummary, POINTS } from "@/server/insights/points";
import { refreshRewards } from "@/server/insights/rewards";
import { getMoneySaved } from "@/server/insights/savings";
import { getRescueScore } from "@/server/insights/score";

export const metadata: Metadata = { title: "Eco Points and Achievements" };

// Eco Points: the points total, the Food Rescue Score with its formula, the
// five achievements, and the history of every award. All of it is read from
// the signed-in user's own records.
//
//   Points        src/server/insights/points.ts
//   Score         src/server/insights/score.ts
//   Achievements  src/server/insights/achievements.ts

/** The rules shown under "How points are earned". The numbers come from POINTS. */
const POINT_RULES = [
  { points: POINTS.ITEM_ADDED, text: "Add a food item to your kitchen." },
  { points: POINTS.CONSUMED_BEFORE_EXPIRY, text: "Record eating food on or before its expiry date." },
  { points: POINTS.RESCUE_BONUS, text: "Rescue bonus: eat it with 0 to 2 days left." },
  { points: POINTS.ZERO_WASTE_WEEK, text: "A Monday-to-Sunday week with at least 3 meals recorded and nothing wasted." },
];

export default async function EcoPage() {
  const user = await requireUser();

  // Pay any zero-waste week or achievement that has become due first.
  await refreshRewards(user.id);

  const [points, achievements, score, saved] = await Promise.all([
    getPointsSummary(user.id),
    getAchievements(user.id),
    getRescueScore(user.id),
    getMoneySaved(user.id),
  ]);
  const unlockedCount = achievements.filter((achievement) => achievement.unlockedAt !== null).length;

  return (
    <>
      <PageHeader
        eyebrow="Eco Points"
        title="Points and achievements"
        description="Everything here is earned from your own records: adding food, eating it in time, and rescuing what is close to its expiry date."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Eco points"
          value={<span data-testid="eco-points-total">{points.total}</span>}
          icon={Leaf}
          tone="forest"
          hint={points.count === 0 ? "No awards yet" : `From ${pluralize(points.count, "award")}`}
          className="col-span-2 lg:col-span-1"
        />
        <StatCard
          label="Achievements"
          value={`${unlockedCount} of ${achievements.length}`}
          icon={Trophy}
          tone="sage"
          hint="Unlocked"
        />
        <StatCard
          label="Estimated money saved"
          value={formatInr(saved.totalInr)}
          icon={IndianRupee}
          tone="oat"
          hint={`${formatInr(saved.thisMonthInr)} this month`}
        />
      </div>

      <div id="rescue-score" className="mt-6 scroll-mt-24">
        <SectionCard title="Food Rescue Score" description="An estimate from the last 30 days of your records.">
          <ScoreBreakdown result={score} />
        </SectionCard>
      </div>

      <section className="mt-6" aria-labelledby="achievements-heading">
        <div className="mb-4">
          <h2 id="achievements-heading" className="text-xl leading-snug">
            Achievements
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Progress is counted from your records every time this page opens.
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((achievement) => (
            <AchievementCard key={achievement.code} achievement={achievement} />
          ))}
        </ul>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SectionCard
          title="Points history"
          description={
            points.count > points.history.length
              ? `The latest ${points.history.length} of ${points.count} awards.`
              : "Every award, newest first."
          }
          className="lg:col-span-2"
        >
          {points.history.length === 0 ? (
            <EmptyState
              icon={Sprout}
              title="No points yet"
              description="Add your first food item to earn your first 5 points."
              action={
                <Button asChild>
                  <Link href="/inventory/new">
                    <Plus aria-hidden="true" />
                    Add food
                  </Link>
                </Button>
              }
            />
          ) : (
            <PointsHistory entries={points.history} />
          )}
        </SectionCard>

        <SectionCard title="How points are earned" description="Each award is stored once and never paid twice.">
          <ul className="space-y-3">
            {POINT_RULES.map((rule) => (
              <li key={rule.text} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 inline-flex h-6 min-w-11 shrink-0 items-center justify-center rounded-full bg-sage px-2 text-xs font-semibold text-forest tabular-nums">
                  +{rule.points}
                </span>
                <span className="leading-relaxed">{rule.text}</span>
              </li>
            ))}
            <li className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 inline-flex h-6 min-w-11 shrink-0 items-center justify-center rounded-full bg-sage px-2 text-xs font-semibold text-forest">
                Bonus
              </span>
              <span className="leading-relaxed">Unlocking an achievement pays its bonus, shown on each card.</span>
            </li>
            <li className="flex items-start gap-3 text-sm text-muted-foreground">
              <span className="mt-0.5 inline-flex h-6 min-w-11 shrink-0 items-center justify-center rounded-full bg-muted px-2 text-xs font-semibold tabular-nums">
                0
              </span>
              <span className="leading-relaxed">
                Wasting food, eating it after its expiry date, or deleting an item earns nothing.
              </span>
            </li>
          </ul>
        </SectionCard>
      </div>
    </>
  );
}
