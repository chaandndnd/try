import { describe, expect, it } from "vitest";
import { FRESHNESS_DISCLAIMER, FRESHNESS_META, freshnessFromDaysLeft, getFreshness } from "@/lib/freshness";

describe("freshness indicator", () => {
  // Every boundary of the rule, both sides.
  it.each([
    [30, "FRESH"],
    [8, "FRESH"],
    [7, "USE_SOON"],
    [3, "USE_SOON"],
    [2, "URGENT"],
    [1, "URGENT"],
    [0, "URGENT"],
    [-1, "EXPIRED"],
    [-30, "EXPIRED"],
  ] as const)("%i days left is %s", (daysLeft, expected) => {
    expect(freshnessFromDaysLeft(daysLeft)).toBe(expected);
  });

  it("is worked out from the expiry date and today", () => {
    expect(getFreshness("2026-06-11", "2026-06-10")).toBe("URGENT"); // expires tomorrow
    expect(getFreshness("2026-06-10", "2026-06-10")).toBe("URGENT"); // expires today
    expect(getFreshness("2026-06-09", "2026-06-10")).toBe("EXPIRED");
    expect(getFreshness("2026-06-18", "2026-06-10")).toBe("FRESH");
  });

  it("never claims food is safe to eat", () => {
    const words = [FRESHNESS_DISCLAIMER, ...Object.values(FRESHNESS_META).flatMap((meta) => [meta.label, meta.hint])]
      .join(" ")
      .toLowerCase();
    expect(words).not.toMatch(/safe to (eat|consume)/);
    expect(FRESHNESS_DISCLAIMER.toLowerCase()).toContain("not a food safety guarantee");
  });
});
