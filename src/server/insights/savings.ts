import "server-only";
import { monthKey, todayIso } from "@/lib/dates";
import { round2 } from "@/lib/format";
import { recentMonths, type MonthBucket } from "./periods";
import { loadEaten, sumOf, type EatenRecord } from "./records";

// Estimated money saved.
//
//   money saved = sum of estimatedValueInr over every consumption record
//                 that was eaten on or before the expiry date
//
// estimatedValueInr is quantity x (price paid / quantity bought), fixed by
// pantry when the record is written, so each record is counted exactly once
// and later edits to the item cannot change old savings. Food eaten after the
// expiry date adds nothing. It is an ESTIMATE: the prices are what the user
// typed in, and the screens always say "estimated".

export const SAVINGS_MONTHS = 6;

export type MonthlySaving = MonthBucket & { savedInr: number };

export type MoneySaved = {
  totalInr: number; // all time
  thisMonthInr: number;
  records: number; // how many records the total is made of
  monthly: MonthlySaving[]; // the last 6 months, oldest first, zero for an empty month
};

/** The pure part: add up records that were eaten in time, in total and per month. */
export function summariseSavings(eaten: EatenRecord[], today: string): MoneySaved {
  const inTime = eaten.filter((record) => record.beforeExpiry);
  const monthly = recentMonths(today, SAVINGS_MONTHS).map((bucket) => ({
    ...bucket,
    savedInr: round2(sumOf(inTime.filter((record) => monthKey(record.day) === bucket.month), (record) => record.valueInr)),
  }));
  return {
    totalInr: round2(sumOf(inTime, (record) => record.valueInr)),
    thisMonthInr: monthly[monthly.length - 1].savedInr,
    records: inTime.length,
    monthly,
  };
}

export async function getMoneySaved(userId: string, today: string = todayIso()): Promise<MoneySaved> {
  return summariseSavings(await loadEaten(userId), today);
}
