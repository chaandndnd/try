// Date helpers.
//
// Purchase and expiry dates are calendar days, not moments in time. They are
// passed around as "YYYY-MM-DD" strings and stored in the database as
// midnight UTC of that day. "Today" is the calendar day on the machine the
// app runs on, which for a local app is the user's own day.

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today's calendar date on this machine, as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** "2026-03-05" -> Date at midnight UTC (the form stored in the database). */
export function isoToDate(iso: string): Date {
  if (!isIsoDate(iso)) throw new Error(`Not a calendar date: ${iso}`);
  return new Date(`${iso}T00:00:00.000Z`);
}

/** A stored date-only value -> "2026-03-05". */
export function dateToIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whole days from one calendar date to another (negative if `to` is earlier). */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((isoToDate(toIso).getTime() - isoToDate(fromIso).getTime()) / DAY_MS);
}

/** Add (or subtract) whole days to a calendar date. */
export function addDays(iso: string, days: number): string {
  return dateToIso(new Date(isoToDate(iso).getTime() + days * DAY_MS));
}

/**
 * Days left until an item expires. 0 means it expires today; negative means
 * the expiry date has passed.
 */
export function daysUntil(expiry: Date | string, today: string = todayIso()): number {
  const expiryIso = typeof expiry === "string" ? expiry : dateToIso(expiry);
  return daysBetween(today, expiryIso);
}

/** The Monday that starts the week containing the given date. */
export function startOfWeek(iso: string): string {
  const weekday = isoToDate(iso).getUTCDay(); // 0 = Sunday
  const sinceMonday = (weekday + 6) % 7;
  return addDays(iso, -sinceMonday);
}

/** "2026-03" for a calendar date: handy for grouping by month. */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "5 Mar 2026" */
export function formatDate(value: Date | string): string {
  const iso = typeof value === "string" ? value : dateToIso(value);
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** "5 Mar" */
export function formatDayMonth(value: Date | string): string {
  const iso = typeof value === "string" ? value : dateToIso(value);
  const [, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

/** "Mar 2026" for a month key such as "2026-03". */
export function formatMonth(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

/** "expires today", "expires tomorrow", "3 days left", "expired 2 days ago". */
export function describeDaysLeft(daysLeft: number): string {
  if (daysLeft === 0) return "Expires today";
  if (daysLeft === 1) return "Expires tomorrow";
  if (daysLeft > 1) return `${daysLeft} days left`;
  if (daysLeft === -1) return "Expired yesterday";
  return `Expired ${Math.abs(daysLeft)} days ago`;
}
