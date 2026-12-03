import { describe, expect, it } from "vitest";
import { createTestUser } from "@tests/helpers/factories";
import { computeRescueScore, getRescueScore, type ScoreInput } from "./score";
import { eat, makeItem, waste } from "./test-support";

// AC-33: the Food Rescue Score is a pure function of the records, gives the
// same answer every time, and has no number when there is nothing to measure.

const NOTHING: ScoreInput = {
  eatenInTime: 0,
  wasted: 0,
  rescues: 0,
  expiredOrSpoiled: 0,
  wastedBefore: 0,
  activeBefore: false,
};

const valueOf = (input: ScoreInput, key: string) => computeRescueScore(input).parts.find((part) => part.key === key)!.value;

describe("computeRescueScore (pure)", () => {
  it("has no score when there is no activity", () => {
    const result = computeRescueScore(NOTHING);
    expect(result.score).toBeNull();
    expect(result.parts.map((part) => part.value)).toEqual([null, null, null]);
    expect(result.parts.map((part) => part.appliedWeight)).toEqual([0, 0, 0]);
  });

  it("is the weighted average of the three parts (50 / 30 / 20)", () => {
    const result = computeRescueScore({
      eatenInTime: 4, // 4 of 5 handled -> 80
      wasted: 1,
      rescues: 1, // 1 of 2 -> 50
      expiredOrSpoiled: 1,
      wastedBefore: 1, // same waste as before -> 50
      activeBefore: true,
    });
    expect(result.parts.map((part) => [part.key, part.weight, part.value])).toEqual([
      ["EATEN_IN_TIME", 50, 80],
      ["RESCUES", 30, 50],
      ["WASTE_TREND", 20, 50],
    ]);
    expect(result.score).toBe(65); // (50 x 80 + 30 x 50 + 20 x 50) / 100
    expect(result.parts.map((part) => part.appliedWeight)).toEqual([50, 30, 20]);
  });

  it("gives the same answer for the same input", () => {
    const input = { eatenInTime: 2.5, wasted: 0.75, rescues: 3, expiredOrSpoiled: 2, wastedBefore: 1.5, activeBefore: true };
    expect(computeRescueScore(input)).toEqual(computeRescueScore({ ...input }));
  });

  it("leaves out a part with nothing to measure and scales the others up", () => {
    // Only parts 1 and 2 can be measured: weights 50 and 30 become 62.5% and 37.5%.
    const result = computeRescueScore({ ...NOTHING, eatenInTime: 4, wasted: 1, rescues: 1, expiredOrSpoiled: 1 });
    expect(result.parts.map((part) => part.value)).toEqual([80, 50, null]);
    expect(result.parts.map((part) => part.appliedWeight)).toEqual([62.5, 37.5, 0]);
    expect(result.score).toBe(69); // (50 x 80 + 30 x 50) / 80 = 68.75
  });

  it("uses a single measurable part on its own", () => {
    expect(computeRescueScore({ ...NOTHING, eatenInTime: 1 }).score).toBe(100);
    expect(computeRescueScore({ ...NOTHING, wasted: 1 }).score).toBe(0);
    expect(computeRescueScore({ ...NOTHING, rescues: 1, expiredOrSpoiled: 3 }).score).toBe(25);
  });

  it.each([
    ["the same waste as before", 2, 2, 50],
    ["no waste now", 0, 2, 100],
    ["half the waste", 1, 2, 75],
    ["double the waste", 4, 2, 0],
    ["three times the waste (kept at 0)", 6, 2, 0],
    ["no waste before and none now", 0, 0, 100],
    ["no waste before but some now", 1, 0, 0],
  ])("waste trend: %s", (_label, wasted, wastedBefore, expected) => {
    expect(valueOf({ ...NOTHING, wasted, wastedBefore, activeBefore: true }, "WASTE_TREND")).toBe(expected);
  });

  it("has no waste trend without records from the 30 days before", () => {
    expect(valueOf({ ...NOTHING, wasted: 1, activeBefore: false }, "WASTE_TREND")).toBeNull();
  });

  it("always stays between 0 and 100", () => {
    const amounts = [0, 0.25, 1, 7];
    for (const eatenInTime of amounts) {
      for (const wasted of amounts) {
        for (const wastedBefore of amounts) {
          const { score } = computeRescueScore({
            eatenInTime,
            wasted,
            rescues: eatenInTime * 4,
            expiredOrSpoiled: wasted * 4,
            wastedBefore,
            activeBefore: true,
          });
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it("explains each part in words", () => {
    const result = computeRescueScore({ eatenInTime: 1.5, wasted: 0.5, rescues: 2, expiredOrSpoiled: 1, wastedBefore: 1, activeBefore: true });
    expect(result.parts.map((part) => part.detail)).toEqual([
      "1.5 items' worth eaten in time, 0.5 items' worth wasted",
      "2 rescued, 1 lost to expiry or spoiling",
      "0.5 items' worth wasted now, 1 items' worth in the 30 days before",
    ]);
  });
});

// With today fixed at 3 Dec 2026 the 30-day window is 4 Nov to 3 Dec, and
// "the 30 days before" is 5 Oct to 3 Nov.
const TODAY = "2026-12-03";

describe("getRescueScore (from the database, fixed dates)", () => {
  it("has no score for a new account", async () => {
    const user = await createTestUser();
    expect((await getRescueScore(user.id, TODAY)).score).toBeNull();
  });

  it("works the score out from shares of items, rescues and the 30 days before", async () => {
    const user = await createTestUser();
    const milk = await makeItem(user.id, { quantity: 4, expiryDate: "2026-12-01" });
    await eat(user.id, milk, "2026-11-30", 1); // rescue (1 day left), share 0.25
    await eat(user.id, milk, "2026-11-10", 1); // in time, share 0.25
    await eat(user.id, milk, "2026-12-02", 1); // after expiry: not counted as eaten in time
    const spinach = await makeItem(user.id, { name: "Spinach", quantity: 2 });
    await waste(user.id, spinach, "2026-11-20", { quantity: 1, reason: "SPOILED" }); // share 0.5
    const bread = await makeItem(user.id, { name: "Bread", quantity: 1 });
    await waste(user.id, bread, "2026-10-20", { reason: "EXCESS_PURCHASE" }); // the 30 days before, share 1

    const result = await getRescueScore(user.id, TODAY);

    // Part 1: 0.5 / (0.5 + 0.5) = 50.  Part 2: 1 / (1 + 1) = 50.
    // Part 3: 50 + 50 x (1 - 0.5) / 1 = 75.
    expect(result.parts.map((part) => part.value)).toEqual([50, 50, 75]);
    expect(result.score).toBe(55); // (50 x 50 + 30 x 50 + 20 x 75) / 100
  });

  it("puts 4 Nov inside the window and 3 Nov in the 30 days before", async () => {
    const user = await createTestUser();
    const rice = await makeItem(user.id, { name: "Rice", expiryDate: "2027-06-30" });
    await eat(user.id, rice, "2026-11-04"); // first day of the window, in time, not a rescue
    const bread = await makeItem(user.id, { name: "Bread" });
    await waste(user.id, bread, "2026-11-03", { reason: "OTHER" }); // last day before the window

    const result = await getRescueScore(user.id, TODAY);

    // Eaten in time 100, no rescue outcomes (left out), waste went from 1 to 0 -> 100.
    expect(result.parts.map((part) => part.value)).toEqual([100, null, 100]);
    expect(result.score).toBe(100);
  });

  it("ignores records older than 60 days", async () => {
    const user = await createTestUser();
    const bread = await makeItem(user.id, { name: "Bread", purchaseDate: "2026-09-01" });
    await waste(user.id, bread, "2026-10-04"); // one day before "the 30 days before" starts

    expect((await getRescueScore(user.id, TODAY)).score).toBeNull();
  });

  it("never counts another user's records", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const ravisBread = await makeItem(ravi.id, { name: "Bread" });
    await waste(ravi.id, ravisBread, "2026-11-20");

    expect((await getRescueScore(asha.id, TODAY)).score).toBeNull();
    expect((await getRescueScore(ravi.id, TODAY)).score).toBe(0);
  });
});
