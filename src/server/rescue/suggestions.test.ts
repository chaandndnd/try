// AC-27: the suggestion rules (low stock, recently finished), tested both on
// the pure builder and through getSuggestions with real rows.

import { describe, expect, it } from "vitest";
import { createTestItem, createTestUser } from "@tests/helpers/factories";
import { db } from "@/lib/db";
import { freshnessFromDaysLeft } from "@/lib/freshness";
import { addShoppingItem, shoppingInputSchema } from "./shopping";
import { buildSuggestions, getSuggestions, type SuggestionItem } from "./suggestions";
import type { MatcherItem } from "./matcher";

function active(name: string, quantity: number, initialQuantity: number, daysLeft = 5): SuggestionItem & MatcherItem {
  return {
    id: name,
    name,
    category: "DAIRY",
    quantity,
    initialQuantity,
    unit: "L",
    status: "ACTIVE",
    daysLeft,
    freshness: freshnessFromDaysLeft(daysLeft),
  };
}

function finished(name: string, daysAgo = 3) {
  return {
    name,
    category: "GRAINS",
    quantity: 0,
    initialQuantity: 2,
    unit: "kg",
    finishedAt: new Date(Date.now() - daysAgo * 86_400_000),
  };
}

describe("buildSuggestions", () => {
  it("suggests items with 25% or less left, and not items with more", () => {
    const result = buildSuggestions({
      active: [active("Milk", 0.25, 1), active("Curd", 0.3, 1), active("Butter", 0, 1)],
      finished: [],
      pendingNames: [],
    });
    expect(result.map((s) => s.name)).toEqual(["Milk"]);
    expect(result[0]).toMatchObject({ reason: "LOW_STOCK", quantity: 1, unit: "L", detail: "Only 0.25 L left" });
  });

  it("does not suggest a low-stock item that has expired", () => {
    expect(buildSuggestions({ active: [active("Milk", 0.1, 1, -1)], finished: [], pendingNames: [] })).toEqual([]);
  });

  it("suggests recently finished items, newest first", () => {
    const result = buildSuggestions({
      active: [],
      finished: [finished("Rice", 10), finished("Atta", 1)],
      pendingNames: [],
    });
    expect(result.map((s) => [s.name, s.reason])).toEqual([
      ["Atta", "RECENTLY_FINISHED"],
      ["Rice", "RECENTLY_FINISHED"],
    ]);
  });

  it("leaves out anything already pending on the list", () => {
    const result = buildSuggestions({
      active: [active("Milk", 0.1, 1)],
      finished: [finished("Rice")],
      pendingNames: ["milk", "Basmati Rice"],
    });
    expect(result).toEqual([]);
  });

  it("leaves out a finished item whose name is back in stock", () => {
    const result = buildSuggestions({
      active: [active("Rice", 2, 2)],
      finished: [finished("Rice")],
      pendingNames: [],
    });
    expect(result).toEqual([]);
  });

  it("suggests a name once even if it is both low and finished", () => {
    const result = buildSuggestions({
      active: [active("Milk", 0.1, 1)],
      finished: [finished("Milk")],
      pendingNames: [],
    });
    expect(result).toHaveLength(1);
    expect(result[0].reason).toBe("LOW_STOCK");
  });
});

describe("getSuggestions", () => {
  it("reads the user's own rows, within the 14-day window, and drops what is pending", async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createTestItem(user.id, { name: "Milk", quantity: 1 });
    const low = await createTestItem(user.id, { name: "Curd", quantity: 1 });
    await db.foodItem.update({ where: { id: low.id }, data: { quantity: 0.2 } });

    const recent = await createTestItem(user.id, { name: "Rice" });
    await db.foodItem.update({ where: { id: recent.id }, data: { status: "FINISHED", quantity: 0, finishedAt: new Date() } });
    const old = await createTestItem(user.id, { name: "Atta" });
    await db.foodItem.update({
      where: { id: old.id },
      data: { status: "FINISHED", quantity: 0, finishedAt: new Date(Date.now() - 30 * 86_400_000) },
    });
    const deleted = await createTestItem(user.id, { name: "Oats" });
    await db.foodItem.update({
      where: { id: deleted.id },
      data: { status: "FINISHED", quantity: 0, finishedAt: new Date(), deletedAt: new Date() },
    });
    const theirs = await createTestItem(other.id, { name: "Tea" });
    await db.foodItem.update({ where: { id: theirs.id }, data: { status: "FINISHED", quantity: 0, finishedAt: new Date() } });

    const names = (await getSuggestions(user.id)).map((s) => s.name).sort();
    expect(names).toEqual(["Curd", "Rice"]);

    await addShoppingItem(user.id, shoppingInputSchema.parse({ name: "Curd", confirm: true, source: "SUGGESTED" }));
    expect((await getSuggestions(user.id)).map((s) => s.name)).toEqual(["Rice"]);
  });
});
