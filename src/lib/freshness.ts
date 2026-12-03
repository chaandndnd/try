// The freshness indicator.
//
// It is worked out from the expiry date every time it is shown; nothing is
// stored. It is an expiry TRACKING indicator only. It says how close the date
// on the pack is; it never says whether food is safe to eat.

import { daysUntil } from "./dates";

export const FRESHNESS_LEVELS = ["FRESH", "USE_SOON", "URGENT", "EXPIRED"] as const;
export type Freshness = (typeof FRESHNESS_LEVELS)[number];

/**
 * The rule:
 *   more than 7 days left -> FRESH
 *   3 to 7 days left      -> USE_SOON
 *   0 to 2 days left      -> URGENT   (0 = expires today)
 *   date has passed       -> EXPIRED
 */
export function freshnessFromDaysLeft(daysLeft: number): Freshness {
  if (daysLeft < 0) return "EXPIRED";
  if (daysLeft <= 2) return "URGENT";
  if (daysLeft <= 7) return "USE_SOON";
  return "FRESH";
}

export function getFreshness(expiry: Date | string, today?: string): Freshness {
  return freshnessFromDaysLeft(daysUntil(expiry, today));
}

export const FRESHNESS_META: Record<
  Freshness,
  { label: string; hint: string; badgeClass: string; dotClass: string }
> = {
  FRESH: {
    label: "Fresh",
    hint: "More than 7 days to the expiry date",
    badgeClass: "bg-sage text-forest",
    dotClass: "bg-forest",
  },
  USE_SOON: {
    label: "Use Soon",
    hint: "3 to 7 days to the expiry date",
    badgeClass: "bg-oat text-[#5c3d0c]",
    dotClass: "bg-[#b8822c]",
  },
  URGENT: {
    label: "Urgent",
    hint: "0 to 2 days to the expiry date",
    badgeClass: "bg-terracotta-deep text-white",
    dotClass: "bg-terracotta-deep",
  },
  EXPIRED: {
    label: "Expired",
    hint: "The expiry date has passed",
    badgeClass: "bg-[#ecd9d4] text-[#7a2a22]",
    dotClass: "bg-[#7a2a22]",
  },
};

/** Shown wherever freshness is explained. Never claim food is safe to eat. */
export const FRESHNESS_DISCLAIMER =
  "This is an expiry tracking indicator based on the date you entered. It is not a food safety guarantee: always check food yourself before eating it.";
