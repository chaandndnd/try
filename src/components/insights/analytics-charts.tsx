"use client";

import type { ReactElement } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, XAxis, YAxis } from "recharts";
import { chartAxis, chartBarRadius, chartColors, chartGrid } from "@/components/shared/chart-theme";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type {
  CategoryWastePoint,
  ConsumptionPoint,
  ExpiryWeekPoint,
  PointsWeekPoint,
  WastePoint,
  WasteSharePoint,
} from "@/server/insights/charts";
import type { MonthlySaving } from "@/server/insights/savings";
import { ChartDataTable, ChartLegend } from "./chart-parts";

// The seven charts of the Analytics page. Each one is a small component that
// receives its points ready-made from src/server/insights/charts.ts and only
// draws them. Every chart uses one y-axis, the shared chart theme, a text
// legend when it has more than one series, a tooltip, and a hidden data table
// for screen readers. Charts are drawn at once, without an entrance animation.

const MARGIN = { top: 8, right: 8, left: 0, bottom: 0 };
const CURSOR = { fill: "var(--muted)", opacity: 0.6 };
const rupees = (value: number) => `₹${value}`;

/** The frame every chart sits in: a fixed height that fills the card's width. */
function Frame({ config, children }: { config: ChartConfig; children: ReactElement }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full">
      {children}
    </ChartContainer>
  );
}

// 1. Consumption trend
export function ConsumptionTrendChart({ data }: { data: ConsumptionPoint[] }) {
  const config = { eaten: { label: "Eaten (items' worth)", color: chartColors.forest } } satisfies ChartConfig;
  return (
    <figure>
      <Frame config={config}>
        <BarChart data={data} accessibilityLayer margin={MARGIN}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="label" {...chartAxis} />
          <YAxis {...chartAxis} width={42} />
          <ChartTooltip cursor={CURSOR} content={<ChartTooltipContent />} />
          <Bar isAnimationActive={false} dataKey="eaten" fill="var(--color-eaten)" radius={chartBarRadius} maxBarSize={28} />
        </BarChart>
      </Frame>
      <ChartDataTable
        caption="Items' worth eaten per week"
        columns={["Week starting", "Eaten", "Records"]}
        rows={data.map((point) => [point.label, point.eaten, point.records])}
      />
    </figure>
  );
}

// 2. Waste trend
export function WasteTrendChart({ data }: { data: WastePoint[] }) {
  const config = { wasted: { label: "Wasted (items' worth)", color: chartColors.terracotta } } satisfies ChartConfig;
  return (
    <figure>
      <Frame config={config}>
        <BarChart data={data} accessibilityLayer margin={MARGIN}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="label" {...chartAxis} />
          <YAxis {...chartAxis} width={42} />
          <ChartTooltip cursor={CURSOR} content={<ChartTooltipContent />} />
          <Bar isAnimationActive={false} dataKey="wasted" fill="var(--color-wasted)" radius={chartBarRadius} maxBarSize={28} />
        </BarChart>
      </Frame>
      <ChartDataTable
        caption="Items' worth wasted per week, with the estimated value"
        columns={["Week starting", "Wasted", "Estimated value in rupees"]}
        rows={data.map((point) => [point.label, point.wasted, point.valueInr])}
      />
    </figure>
  );
}

// 3. Most-wasted categories (horizontal bars, biggest first)
export function WastedCategoriesChart({ data }: { data: CategoryWastePoint[] }) {
  const config = { valueInr: { label: "Estimated value wasted (₹)", color: chartColors.terracotta } } satisfies ChartConfig;
  return (
    <figure>
      <Frame config={config}>
        <BarChart data={data} layout="vertical" accessibilityLayer margin={{ ...MARGIN, right: 16 }}>
          <CartesianGrid {...chartGrid} vertical horizontal={false} />
          <XAxis type="number" {...chartAxis} tickFormatter={rupees} />
          <YAxis type="category" dataKey="label" {...chartAxis} width={84} />
          <ChartTooltip cursor={CURSOR} content={<ChartTooltipContent />} />
          <Bar isAnimationActive={false} dataKey="valueInr" fill="var(--color-valueInr)" radius={[0, 8, 8, 0]} maxBarSize={26} />
        </BarChart>
      </Frame>
      <ChartDataTable
        caption="Estimated rupees wasted per category"
        columns={["Category", "Estimated value in rupees", "Records"]}
        rows={data.map((point) => [point.label, point.valueInr, point.records])}
      />
    </figure>
  );
}

/**
 * An x-axis label written on two lines: "23 Nov" becomes "23" over "Nov".
 * Recharts hides labels that would overlap; two short lines never do, so
 * every bar keeps its label. Recharts passes x, y and payload itself.
 */
function TwoLineTick({ x = 0, y = 0, payload }: { x?: number | string; y?: number | string; payload?: { value: string } }) {
  const [first, ...rest] = String(payload?.value ?? "").split(" ");
  return (
    <text x={x} y={y} textAnchor="middle" fill={chartAxis.tick.fill} fontSize={chartAxis.tick.fontSize}>
      <tspan x={x} dy={14}>
        {first}
      </tspan>
      <tspan x={x} dy={14}>
        {rest.join(" ")}
      </tspan>
    </text>
  );
}

// 4. Expiry trend (stacked: used up + still in the kitchen)
export function ExpiryTrendChart({ data }: { data: ExpiryWeekPoint[] }) {
  const config = {
    usedUp: { label: "Used up", color: chartColors.forest },
    inKitchen: { label: "Still in the kitchen", color: chartColors.oat },
  } satisfies ChartConfig;
  // The axis label is written on two lines ("23" over "Nov") so that all nine
  // weeks fit under their bars, even on a phone. The tooltip gives the week in full.
  const rows = data.map((point) => ({
    ...point,
    label: point.isThisWeek ? "This week" : point.label,
    week: point.isThisWeek ? `This week (from ${point.label})` : `Week of ${point.label}`,
  }));
  return (
    <figure>
      <ChartLegend
        items={[
          { label: "Used up", color: chartColors.forest },
          { label: "Still in the kitchen", color: chartColors.oat },
        ]}
      />
      <Frame config={config}>
        <BarChart data={rows} accessibilityLayer margin={MARGIN}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} height={42} tick={<TwoLineTick />} />
          <YAxis {...chartAxis} width={28} allowDecimals={false} />
          <ChartTooltip
            cursor={CURSOR}
            content={<ChartTooltipContent labelFormatter={(_, payload) => payload?.[0]?.payload?.week ?? ""} />}
          />
          <Bar isAnimationActive={false} dataKey="usedUp" stackId="items" fill="var(--color-usedUp)" stroke="var(--card)" strokeWidth={1} maxBarSize={28} />
          <Bar
            isAnimationActive={false}
            dataKey="inKitchen"
            stackId="items"
            fill="var(--color-inKitchen)"
            stroke="var(--card)"
            strokeWidth={1}
            radius={chartBarRadius}
            maxBarSize={28}
          />
        </BarChart>
      </Frame>
      <ChartDataTable
        caption="Items by the week of their expiry date"
        columns={["Week", "Used up", "Still in the kitchen"]}
        rows={rows.map((point) => [point.week, point.usedUp, point.inKitchen])}
      />
    </figure>
  );
}

// 5. Estimated money saved, per month
export function MoneySavedChart({ data }: { data: MonthlySaving[] }) {
  const config = { savedInr: { label: "Estimated saving (₹)", color: chartColors.forest } } satisfies ChartConfig;
  // "Nov 2026" is too wide for a phone; the axis shows "Nov" and the tooltip the full month.
  const rows = data.map((point) => ({ ...point, short: point.label.slice(0, 3) }));
  return (
    <figure>
      <Frame config={config}>
        <BarChart data={rows} accessibilityLayer margin={MARGIN}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="short" {...chartAxis} />
          <YAxis {...chartAxis} width={56} tickFormatter={rupees} />
          <ChartTooltip
            cursor={CURSOR}
            content={<ChartTooltipContent labelFormatter={(_, payload) => payload?.[0]?.payload?.label ?? ""} />}
          />
          <Bar isAnimationActive={false} dataKey="savedInr" fill="var(--color-savedInr)" radius={chartBarRadius} maxBarSize={40} />
        </BarChart>
      </Frame>
      <ChartDataTable
        caption="Estimated money saved per month"
        columns={["Month", "Estimated saving in rupees"]}
        rows={data.map((point) => [point.label, point.savedInr])}
      />
    </figure>
  );
}

// 6. Eco points: earned each week (bars) and the running total (line), both in points
export function PointsEarnedChart({ data }: { data: PointsWeekPoint[] }) {
  const config = {
    earned: { label: "Earned that week", color: chartColors.sage },
    runningTotal: { label: "Running total", color: chartColors.forest },
  } satisfies ChartConfig;
  return (
    <figure>
      <ChartLegend
        items={[
          { label: "Earned that week", color: chartColors.sage },
          { label: "Running total", color: chartColors.forest },
        ]}
      />
      <Frame config={config}>
        <ComposedChart data={data} accessibilityLayer margin={MARGIN}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="label" {...chartAxis} />
          <YAxis {...chartAxis} width={40} allowDecimals={false} />
          <ChartTooltip cursor={CURSOR} content={<ChartTooltipContent />} />
          <Bar isAnimationActive={false} dataKey="earned" fill="var(--color-earned)" radius={chartBarRadius} maxBarSize={28} />
          <Line
            isAnimationActive={false}
            dataKey="runningTotal"
            type="monotone"
            stroke="var(--color-runningTotal)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--color-runningTotal)", stroke: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </Frame>
      <ChartDataTable
        caption="Eco points earned per week and the running total"
        columns={["Week starting", "Earned", "Running total"]}
        rows={data.map((point) => [point.label, point.earned, point.runningTotal])}
      />
    </figure>
  );
}

// 7. Waste-reduction progress: the wasted share of each week, in percent (lower is better)
export function WasteReductionChart({ data }: { data: WasteSharePoint[] }) {
  const config = { wasteSharePercent: { label: "Wasted share (%)", color: chartColors.terracotta } } satisfies ChartConfig;
  return (
    <figure>
      <Frame config={config}>
        <LineChart data={data} accessibilityLayer margin={MARGIN}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="label" {...chartAxis} />
          <YAxis {...chartAxis} width={50} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value: number) => `${value}%`} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Line
            isAnimationActive={false}
            dataKey="wasteSharePercent"
            type="linear"
            stroke="var(--color-wasteSharePercent)"
            strokeWidth={2}
            connectNulls
            dot={{ r: 4, fill: "var(--color-wasteSharePercent)", stroke: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </Frame>
      <ChartDataTable
        caption="Share of handled food that was wasted, per week"
        columns={["Week starting", "Wasted share in percent"]}
        rows={data.map((point) => [point.label, point.wasteSharePercent ?? "no records"])}
      />
    </figure>
  );
}
