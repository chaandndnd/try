"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { chartAxis, chartBarRadius, chartColors, chartGrid } from "@/components/shared/chart-theme";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { EatenVsWastedPoint } from "@/server/insights/charts";
import { ChartDataTable, ChartLegend } from "./chart-parts";

// Dashboard chart: how much was eaten and how much was wasted in each of the
// last 8 weeks, side by side. Amounts are "items' worth" (1 = one whole item).

const config = {
  eaten: { label: "Eaten", color: chartColors.forest },
  wasted: { label: "Wasted", color: chartColors.terracotta },
} satisfies ChartConfig;

export function EatenVsWastedChart({ data }: { data: EatenVsWastedPoint[] }) {
  return (
    <figure>
      <ChartLegend
        items={[
          { label: "Eaten", color: chartColors.forest },
          { label: "Wasted", color: chartColors.terracotta },
        ]}
      />
      <ChartContainer config={config} className="aspect-auto h-72 w-full">
        <BarChart data={data} accessibilityLayer barGap={2} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="label" {...chartAxis} />
          <YAxis {...chartAxis} width={42} allowDecimals />
          <ChartTooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltipContent />} />
          <Bar isAnimationActive={false} dataKey="eaten" fill="var(--color-eaten)" radius={chartBarRadius} maxBarSize={22} />
          <Bar isAnimationActive={false} dataKey="wasted" fill="var(--color-wasted)" radius={chartBarRadius} maxBarSize={22} />
        </BarChart>
      </ChartContainer>
      <ChartDataTable
        caption="Items' worth eaten and wasted per week"
        columns={["Week starting", "Eaten", "Wasted"]}
        rows={data.map((point) => [point.label, point.eaten, point.wasted])}
      />
    </figure>
  );
}
