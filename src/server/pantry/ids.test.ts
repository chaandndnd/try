import { describe, expect, it } from "vitest";
import { createTestConsumption, createTestItem, createTestUser } from "@tests/helpers/factories";
import { addDays, todayIso } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { readId, requireId } from "@/server/pantry/ids";
import { foodItemUpdateSchema, updateItem } from "@/server/pantry/items";

// Tests for ids taken from a URL, and for the rule that record look-ups
// carry the user's id (security review notes S-12 and S-13).

describe("ids from a URL (S-12)", () => {
  it("accepts an id of a sensible length", () => {
    expect(readId("cmabc123def456")).toBe("cmabc123def456");
    expect(requireId("x".repeat(64), "Food item")).toBe("x".repeat(64));
  });

  it.each([
    ["an empty id", ""],
    ["an id that is far too long", "x".repeat(65)],
    ["a 6000-character id", "a".repeat(6000)],
    ["something that is not text", 42],
    ["nothing at all", undefined],
  ])("treats %s as 'not found', never as a validation error", (_label, raw) => {
    expect(readId(raw)).toBeNull();
    let thrown: unknown;
    try {
      requireId(raw, "Food item");
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(AppError);
    expect(thrown).toMatchObject({ status: 404, code: "NOT_FOUND", message: "Food item not found." });
  });
});

describe("record look-ups carry the user's id (S-13)", () => {
  it("only the owner's own records lock an item's quantity", async () => {
    const asha = await createTestUser("Asha");
    const ravi = await createTestUser("Ravi");
    const today = todayIso();
    const item = await createTestItem(asha.id, { quantity: 3 });
    // A record that names Asha's item but carries Ravi's id. The app can
    // never write one; it is planted here to prove the filter is applied.
    await createTestConsumption(ravi.id, item, { quantity: 1 });

    const edited = await updateItem(
      asha.id,
      item.id,
      foodItemUpdateSchema.parse({
        name: "Milk",
        category: "DAIRY",
        quantity: 5,
        unit: "L",
        purchaseDate: today,
        expiryDate: addDays(today, 5),
        storageLocation: "REFRIGERATOR",
        priceInr: 60,
      }),
    );
    expect(edited).toMatchObject({ quantity: 5, initialQuantity: 5 });
  });
});
