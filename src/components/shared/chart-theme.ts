// Shared look for every Recharts chart, so charts across pages match.
//
//   <BarChart data={rows}>
//     <CartesianGrid {...chartGrid} />
//     <XAxis dataKey="label" {...chartAxis} />
//     <YAxis {...chartAxis} />
//     <Bar dataKey="consumed" fill={chartColors.forest} radius={chartBarRadius} />
//   </BarChart>

export const chartColors = {
  forest: "var(--forest)",
  terracotta: "var(--terracotta)",
  sage: "var(--sage-deep)",
  oat: "var(--oat-deep)",
  ink: "#5b635b",
  grid: "#e3decd",
} as const;

/** Colour order for series and pie slices. */
export const chartPalette = [
  chartColors.forest,
  chartColors.terracotta,
  chartColors.sage,
  chartColors.oat,
  chartColors.ink,
  "#3a6351",
  "#9c4f2b",
  "#bcc9b3",
];

export const chartAxis = {
  tickLine: false,
  axisLine: false,
  tickMargin: 10,
  tick: { fill: "#5b635b", fontSize: 12 },
} as const;

export const chartGrid = {
  vertical: false,
  stroke: chartColors.grid,
  strokeDasharray: "3 4",
} as const;

export const chartBarRadius: [number, number, number, number] = [8, 8, 0, 0];
