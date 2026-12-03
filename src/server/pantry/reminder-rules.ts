import type { NotificationType } from "@/lib/constants";
import { formatDate } from "@/lib/dates";

// The reminder rule: which reminder, if any, an item should have today.
//
// Pure functions only (no database), so every boundary is easy to test.
//
//   days left to the expiry date    stage      title
//   more than 7                     none       -
//   4 to 7                          D7         "<name>: expiring within a week"
//   2 or 3                          D3         "<name>: expiring within 3 days"
//   1                               D1         "<name>: expiring tomorrow"
//   0                               D0         "<name>: expiring today"
//   below 0 (the date has passed)   EXPIRED    "<name>: past its expiry date"
//
// An item gets ONE reminder per stage (the database enforces it), and only
// for the stage it is in now: milk added with one day left gets "expiring
// tomorrow", not a backlog of the earlier stages.
//
// Wording rules:
//   - The name comes first, so it is still readable when a long title is cut.
//   - No verb that has to agree with the name, and no "it": the user types
//     the name, and it may be singular ("Milk") or plural ("Tomatoes").
//   - Say what to do next. Never say whether food is safe.

export function reminderStage(daysLeft: number): NotificationType | null {
  if (daysLeft < 0) return "EXPIRED";
  if (daysLeft === 0) return "D0";
  if (daysLeft === 1) return "D1";
  if (daysLeft <= 3) return "D3";
  if (daysLeft <= 7) return "D7";
  return null;
}

export type Reminder = { type: NotificationType; title: string; message: string };

const RESCUE_HINT = "or find a recipe in Rescue My Food";

/** The reminder for an item with this many days left, or null if none is due. */
export function reminderFor(name: string, daysLeft: number, expiryDate: string): Reminder | null {
  const type = reminderStage(daysLeft);
  switch (type) {
    case null:
      return null;
    case "D7":
      return {
        type,
        title: `${name}: expiring within a week`,
        message: `The date you entered is ${formatDate(expiryDate)}. Plan a meal this week, ${RESCUE_HINT}.`,
      };
    case "D3":
      return {
        type,
        title: `${name}: expiring within 3 days`,
        message: `The date you entered is ${formatDate(expiryDate)}. Plan a meal in the next couple of days, ${RESCUE_HINT}.`,
      };
    case "D1":
      return {
        type,
        title: `${name}: expiring tomorrow`,
        message: `Plan a meal for today or tomorrow, ${RESCUE_HINT}.`,
      };
    case "D0":
      return {
        type,
        title: `${name}: expiring today`,
        message: `Today is the date you entered. Plan a meal for today, ${RESCUE_HINT}.`,
      };
    case "EXPIRED":
      return {
        type,
        title: `${name}: past its expiry date`,
        message: `The date you entered was ${formatDate(expiryDate)}. Take a look yourself, then record what happened, eaten or wasted, so your inventory stays accurate.`,
      };
  }
}
