import { apiRoute, readJson } from "@/lib/api";
import { consumptionInputSchema, recordConsumption } from "@/server/pantry/records";

// POST /api/consumption  { foodItemId, quantity, date }
// "I ate this": takes the quantity off the item's stock and writes a
// consumption record.
// -> 201 { item: InventoryItem, recordId, activity: ActivityResult }
// 400 with a message per field (too much, a future date...), 404 if the
// signed-in user has no such item.
export const POST = apiRoute(
  async ({ req, user }) => {
    const input = await readJson(req, consumptionInputSchema);
    return recordConsumption(user.id, input);
  },
  { status: 201 },
);
