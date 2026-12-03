import { apiRoute, readJson } from "@/lib/api";
import { recordWaste, wasteInputSchema } from "@/server/pantry/records";

// POST /api/waste  { foodItemId, quantity, date, reason, note? }
// "I wasted this": takes the quantity off the item's stock and writes a
// waste record. Waste never earns points.
// -> 201 { item: InventoryItem, recordId, activity: ActivityResult }
// 400 with a message per field, 404 if the signed-in user has no such item.
export const POST = apiRoute(
  async ({ req, user }) => {
    const input = await readJson(req, wasteInputSchema);
    return recordWaste(user.id, input);
  },
  { status: 201 },
);
