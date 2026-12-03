import { describe, expect, it } from "vitest";
import {
  addDays,
  dateToIso,
  daysBetween,
  daysUntil,
  describeDaysLeft,
  formatDate,
  isIsoDate,
  isoToDate,
  monthKey,
  startOfWeek,
  todayIso,
} from "@/lib/dates";

describe("dates", () => {
  it("accepts real calendar dates only", () => {
    expect(isIsoDate("2026-03-05")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-3-5")).toBe(false);
    expect(isIsoDate("tomorrow")).toBe(false);
  });

  it("uses the local calendar day for today", () => {
    expect(todayIso(new Date(2026, 0, 9, 23, 59))).toBe("2026-01-09");
    expect(todayIso(new Date(2026, 0, 10, 0, 1))).toBe("2026-01-10");
  });

  it("round-trips between text and stored dates", () => {
    expect(dateToIso(isoToDate("2026-12-31"))).toBe("2026-12-31");
    expect(() => isoToDate("nope")).toThrow();
  });

  it("counts whole days, across months and leap days", () => {
    expect(daysBetween("2026-01-01", "2026-01-01")).toBe(0);
    expect(daysBetween("2026-01-31", "2026-02-01")).toBe(1);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-01-10", "2026-01-03")).toBe(-7);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("works out days until expiry", () => {
    expect(daysUntil("2026-06-10", "2026-06-10")).toBe(0);
    expect(daysUntil("2026-06-11", "2026-06-10")).toBe(1);
    expect(daysUntil(isoToDate("2026-06-08"), "2026-06-10")).toBe(-2);
  });

  it("finds the Monday of a week and the month of a date", () => {
    expect(startOfWeek("2026-12-03")).toBe("2026-11-30"); // a Thursday
    expect(startOfWeek("2026-11-30")).toBe("2026-11-30"); // a Monday
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30"); // a Sunday
    expect(monthKey("2026-12-03")).toBe("2026-12");
  });

  it("describes dates in words", () => {
    expect(formatDate("2026-03-05")).toBe("5 Mar 2026");
    expect(describeDaysLeft(0)).toBe("Expires today");
    expect(describeDaysLeft(1)).toBe("Expires tomorrow");
    expect(describeDaysLeft(4)).toBe("4 days left");
    expect(describeDaysLeft(-1)).toBe("Expired yesterday");
    expect(describeDaysLeft(-3)).toBe("Expired 3 days ago");
  });
});
