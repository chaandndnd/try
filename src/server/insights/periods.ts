import { addDays, formatDayMonth, formatMonth, monthKey, startOfWeek, todayIso } from "@/lib/dates";

// Weeks and months for the charts and the score.
//
// Every chart is drawn over a fixed list of periods (for example the last 12
// weeks), so a week with no records still appears, as a zero. These helpers
// build those lists. A week is named by its Monday ("2026-11-02"), a month by
// its key ("2026-11").

export type WeekBucket = { weekStart: string; label: string }; // label: "2 Nov"
export type MonthBucket = { month: string; label: string }; // label: "Nov 2026"

/** The last `count` weeks, oldest first, ending with the week that contains today. */
export function recentWeeks(today: string, count: number): WeekBucket[] {
  const thisMonday = startOfWeek(today);
  return Array.from({ length: count }, (_, index) => {
    const weekStart = addDays(thisMonday, (index - (count - 1)) * 7);
    return { weekStart, label: formatDayMonth(weekStart) };
  });
}

/** `before` weeks before this one, this week, and `after` weeks after it, oldest first. */
export function weeksAround(today: string, before: number, after: number): WeekBucket[] {
  const thisMonday = startOfWeek(today);
  return Array.from({ length: before + 1 + after }, (_, index) => {
    const weekStart = addDays(thisMonday, (index - before) * 7);
    return { weekStart, label: formatDayMonth(weekStart) };
  });
}

/** The last `count` months, oldest first, ending with the month that contains today. */
export function recentMonths(today: string, count: number): MonthBucket[] {
  const [year, month] = monthKey(today).split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    // Count months from year 0 so going back past January is plain arithmetic.
    const monthsSinceYearZero = year * 12 + (month - 1) - (count - 1 - index);
    const bucketYear = Math.floor(monthsSinceYearZero / 12);
    const bucketMonth = (monthsSinceYearZero % 12) + 1;
    const key = `${bucketYear}-${String(bucketMonth).padStart(2, "0")}`;
    return { month: key, label: formatMonth(key) };
  });
}

/**
 * The calendar day (on this machine) of a stored timestamp such as createdAt.
 * Dates the user enters are already calendar days; this is only for
 * timestamps the database writes by itself.
 */
export function localDay(timestamp: Date): string {
  return todayIso(timestamp);
}
