import {
  CalendarClock,
  ChartColumn,
  IndianRupee,
  Leaf,
  Recycle,
  Trash2,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  ConsumptionTrendChart,
  ExpiryTrendChart,
  MoneySavedChart,
  PointsEarnedChart,
  WasteReductionChart,
  WastedCategoriesChart,
  WasteTrendChart,
} from "@/components/insights/analytics-charts";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { requireUser } from "@/lib/auth/session";
import { formatInr } from "@/lib/format";
import { getAnalytics } from "@/server/insights/charts";
import { getMoneySaved } from "@/server/insights/savings";

export const metadata: Metadata = { title: "Analytics" };

// Analytics: seven charts drawn from the signed-in user's own records.
// A chart with no records behind it shows an empty state, never sample data.
// The numbers come from src/server/insights/charts.ts; this page only lays
// the charts out and writes the captions.

/** One chart in its card: a title, a one-line caption, and the chart or its empty state. */
function ChartCard({
  title,
  caption,
  hasData,
  emptyIcon,
  emptyTitle,
  emptyText,
  note,
  aside,
  className,
  testId,
  children,
}: {
  title: string;
  caption: string;
  hasData: boolean;
  emptyIcon: LucideIcon;
  emptyTitle: string;
  emptyText: string;
  note?: ReactNode; // small print under the chart, for example a formula
  aside?: ReactNode; // a headline number in the card's top-right corner
  className?: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <SectionCard title={title} description={caption} action={hasData ? aside : undefined} className={className}>
      <div data-testid={testId} data-has-data={hasData}>
        {hasData ? children : <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyText} className="py-10" />}
        {note ? <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{note}</p> : null}
      </div>
    </SectionCard>
  );
}

export default async function AnalyticsPage() {
  const user = await requireUser();
  const [charts, saved] = await Promise.all([getAnalytics(user.id), getMoneySaved(user.id)]);

  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Your kitchen in charts"
        description="Drawn from what you have recorded. Amounts are in items' worth: one whole item counts as 1, half a pack as 0.5."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Consumption trend"
          caption="How much you ate each week, over the last 12 weeks."
          hasData={charts.consumptionTrend.hasData}
          emptyIcon={Utensils}
          emptyTitle="Nothing eaten yet"
          emptyText="Record eating an item and its week appears here."
          testId="chart-consumption"
        >
          <ConsumptionTrendChart data={charts.consumptionTrend.data} />
        </ChartCard>

        <ChartCard
          title="Waste trend"
          caption="How much was thrown away each week. Lower is better."
          hasData={charts.wasteTrend.hasData}
          emptyIcon={Trash2}
          emptyTitle="No waste recorded"
          emptyText="Nothing has been recorded as wasted."
          testId="chart-waste"
        >
          <WasteTrendChart data={charts.wasteTrend.data} />
        </ChartCard>

        <ChartCard
          title="Waste-reduction progress"
          caption="Of everything you ate or wasted in a week, the share that was wasted. A falling line is progress."
          hasData={charts.wasteReduction.hasData}
          emptyIcon={Recycle}
          emptyTitle="No progress to show yet"
          emptyText="This line starts with your first eaten or wasted record."
          note={charts.wasteReduction.hasData ? "Weeks with no records have no point on the line." : undefined}
          className="lg:col-span-2"
          testId="chart-waste-reduction"
        >
          <WasteReductionChart data={charts.wasteReduction.data} />
        </ChartCard>

        <ChartCard
          title="Most-wasted categories"
          caption="Where the waste is, by estimated value. All time."
          hasData={charts.wastedCategories.hasData}
          emptyIcon={ChartColumn}
          emptyTitle="No waste by category"
          emptyText="When something is recorded as wasted, its category shows up here."
          testId="chart-categories"
        >
          <WastedCategoriesChart data={charts.wastedCategories.data} />
        </ChartCard>

        <ChartCard
          title="Expiry trend"
          caption="Items by the week of their expiry date: the last 4 weeks, this week and the next 4."
          hasData={charts.expiryTrend.hasData}
          emptyIcon={CalendarClock}
          emptyTitle="No expiry dates in range"
          emptyText="Items with an expiry date within 4 weeks of today appear here."
          testId="chart-expiry"
        >
          <ExpiryTrendChart data={charts.expiryTrend.data} />
        </ChartCard>

        <ChartCard
          title="Estimated money saved"
          caption="The value of food eaten on or before its expiry date, per month."
          hasData={charts.moneySaved.hasData}
          emptyIcon={IndianRupee}
          emptyTitle="No savings to show yet"
          emptyText="Eat something before its expiry date and its estimated value is counted here."
          note="An estimate: quantity eaten × (price you entered ÷ quantity bought), added up for every record eaten on or before its expiry date. Each record is counted once."
          aside={
            <p className="text-right">
              <span className="block font-heading text-2xl leading-none tabular-nums" data-testid="money-saved-total">
                {formatInr(saved.totalInr)}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">estimated, all time</span>
            </p>
          }
          testId="chart-money"
        >
          <MoneySavedChart data={charts.moneySaved.data} />
        </ChartCard>

        <ChartCard
          title="Eco points earned"
          caption="Points earned each week and your running total."
          hasData={charts.pointsEarned.hasData}
          emptyIcon={Leaf}
          emptyTitle="No points yet"
          emptyText="Add a food item to earn your first 5 points."
          testId="chart-points"
        >
          <PointsEarnedChart data={charts.pointsEarned.data} />
        </ChartCard>
      </div>
    </>
  );
}
