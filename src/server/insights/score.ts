import "server-only";
import { addDays, todayIso } from "@/lib/dates";
import { formatQuantity } from "@/lib/format";
import { loadEaten, loadWasted, sumOf } from "./records";

// The Food Rescue Score: one number from 0 to 100, worked out from the
// user's own records of the last 30 days. It is an ESTIMATE of how well food
// is being used up, and it is always shown with its three parts.
//
//   Part 1  Eaten in time   weight 50   E / (E + W)
//           E = amount eaten on or before the expiry date
//           W = amount wasted
//           (amounts are shares of an item: see records.ts)
//
//   Part 2  Rescues         weight 30   R / (R + X)
//           R = records eaten with 0 to 2 days left (rescues)
//           X = waste records whose reason is Expired or Spoiled
//
//   Part 3  Waste trend     weight 20   50 + 50 x (before - now) / before
//           now    = W in the last 30 days
//           before = W in the 30 days before that
//           kept between 0 and 100: same waste = 50, none now = 100,
//           doubled = 0. If nothing was wasted before: 100 when nothing is
//           wasted now, otherwise 0.
//
// Each part is a value from 0 to 100. The score is their weighted average.
// A part with nothing to measure is LEFT OUT and the other weights are scaled
// up to fill the gap:
//   part 1 needs E + W > 0;  part 2 needs R + X > 0;
//   part 3 needs at least one eaten or wasted record in the 30 days before.
// If no part can be measured there is no score: "not enough activity yet".

export const SCORE_WINDOW_DAYS = 30;

export const SCORE_WEIGHTS = { EATEN_IN_TIME: 50, RESCUES: 30, WASTE_TREND: 20 } as const;
export type ScorePartKey = keyof typeof SCORE_WEIGHTS;

/** The six numbers the score is worked out from. */
export type ScoreInput = {
  eatenInTime: number; // E: shares eaten before expiry, last 30 days
  wasted: number; // W: shares wasted, last 30 days
  rescues: number; // R: rescued consumption records, last 30 days
  expiredOrSpoiled: number; // X: waste records with reason EXPIRED or SPOILED, last 30 days
  wastedBefore: number; // W in the 30 days before the window
  activeBefore: boolean; // any eaten or wasted record in the 30 days before the window
};

export type ScorePart = {
  key: ScorePartKey;
  label: string;
  weight: number; // 50, 30 or 20
  value: number | null; // 0 to 100, or null when there is nothing to measure
  appliedWeight: number; // the weight after scaling, in percent (0 when left out)
  detail: string; // the numbers behind the value, in plain words
};

export type RescueScore = {
  score: number | null; // 0 to 100, or null for "not enough activity yet"
  parts: ScorePart[];
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Part 1: the share of handled food that was eaten in time. */
function eatenInTimeValue(input: ScoreInput): number | null {
  const handled = input.eatenInTime + input.wasted;
  return handled > 0 ? (100 * input.eatenInTime) / handled : null;
}

/** Part 2: of the items that came down to the wire, how many were rescued. */
function rescuesValue(input: ScoreInput): number | null {
  const outcomes = input.rescues + input.expiredOrSpoiled;
  return outcomes > 0 ? (100 * input.rescues) / outcomes : null;
}

/** Part 3: is there less waste than in the 30 days before? */
function wasteTrendValue(input: ScoreInput): number | null {
  if (!input.activeBefore) return null;
  if (input.wastedBefore === 0) return input.wasted === 0 ? 100 : 0;
  return clamp(50 + (50 * (input.wastedBefore - input.wasted)) / input.wastedBefore, 0, 100);
}

function describeParts(input: ScoreInput): Record<ScorePartKey, string> {
  const amount = (shares: number) => `${formatQuantity(shares)} items' worth`;
  return {
    EATEN_IN_TIME:
      input.eatenInTime + input.wasted > 0
        ? `${amount(input.eatenInTime)} eaten in time, ${amount(input.wasted)} wasted`
        : "Nothing eaten in time or wasted in the last 30 days",
    RESCUES:
      input.rescues + input.expiredOrSpoiled > 0
        ? `${input.rescues} rescued, ${input.expiredOrSpoiled} lost to expiry or spoiling`
        : "No rescues and nothing expired or spoiled in the last 30 days",
    WASTE_TREND: input.activeBefore
      ? `${amount(input.wasted)} wasted now, ${amount(input.wastedBefore)} in the 30 days before`
      : "No records from the 30 days before to compare with",
  };
}

/**
 * The pure rule: six numbers in, the score and its three parts out.
 * No database and no clock, so the same input always gives the same score.
 */
export function computeRescueScore(input: ScoreInput): RescueScore {
  const values: Record<ScorePartKey, number | null> = {
    EATEN_IN_TIME: eatenInTimeValue(input),
    RESCUES: rescuesValue(input),
    WASTE_TREND: wasteTrendValue(input),
  };
  const labels: Record<ScorePartKey, string> = {
    EATEN_IN_TIME: "Eaten in time",
    RESCUES: "Rescues",
    WASTE_TREND: "Waste trend",
  };
  const details = describeParts(input);
  const keys = Object.keys(SCORE_WEIGHTS) as ScorePartKey[];

  // Only the parts that could be measured share the 100%.
  const measuredWeight = sumOf(keys, (key) => (values[key] === null ? 0 : SCORE_WEIGHTS[key]));
  const weighted = sumOf(keys, (key) => (values[key] ?? 0) * SCORE_WEIGHTS[key]);

  const parts: ScorePart[] = keys.map((key) => {
    const value = values[key];
    return {
      key,
      label: labels[key],
      weight: SCORE_WEIGHTS[key],
      value: value === null ? null : Math.round(value),
      // One decimal place, so 50 of 80 shows as 62.5 and the parts still add up to 100.
      appliedWeight: value === null ? 0 : Math.round((1000 * SCORE_WEIGHTS[key]) / measuredWeight) / 10,
      detail: details[key],
    };
  });

  return { score: measuredWeight > 0 ? Math.round(weighted / measuredWeight) : null, parts };
}

/** Read the last 60 days of records and work out the score for today. */
export async function getRescueScore(userId: string, today: string = todayIso()): Promise<RescueScore> {
  const windowStart = addDays(today, -(SCORE_WINDOW_DAYS - 1)); // 30 days, today included
  const beforeStart = addDays(windowStart, -SCORE_WINDOW_DAYS);
  const range = { from: beforeStart, to: today };
  const [eaten, wasted] = await Promise.all([loadEaten(userId, range), loadWasted(userId, range)]);

  const inWindow = (record: { day: string }) => record.day >= windowStart;
  const eatenNow = eaten.filter(inWindow);
  const wastedNow = wasted.filter(inWindow);
  const wastedBefore = wasted.filter((record) => !inWindow(record));

  return computeRescueScore({
    eatenInTime: sumOf(eatenNow.filter((record) => record.beforeExpiry), (record) => record.share),
    wasted: sumOf(wastedNow, (record) => record.share),
    rescues: eatenNow.filter((record) => record.rescued).length,
    expiredOrSpoiled: wastedNow.filter((record) => record.reason === "EXPIRED" || record.reason === "SPOILED").length,
    wastedBefore: sumOf(wastedBefore, (record) => record.share),
    activeBefore: eaten.some((record) => !inWindow(record)) || wastedBefore.length > 0,
  });
}
