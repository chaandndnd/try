import { apiRoute, readJson, readQuery } from "@/lib/api";
import { createItem, foodItemInputSchema } from "@/server/pantry/items";
import { syncNotifications } from "@/server/pantry/notifications";
import { itemListQuerySchema } from "@/server/pantry/list-filters";
import { listItems } from "@/server/pantry/queries";

// /api/food: the inventory list and adding an item.
// The user always comes from the session (apiRoute), never from the request.

// GET /api/food?search=&category=&freshness=&status=&sort=
// -> { items: InventoryItem[] }
export const GET = apiRoute(async ({ req, user }) => {
  const filters = readQuery(req, itemListQuerySchema);
  return { items: await listItems(user.id, filters) };
});

// POST /api/food  { name, category, quantity, unit, purchaseDate, expiryDate,
//                   storageLocation, priceInr, notes? }
// -> 201 { item: InventoryItem, activity: ActivityResult }
export const POST = apiRoute(
  async ({ req, user }) => {
    const input = await readJson(req, foodItemInputSchema);
    const result = await createItem(user.id, input);
    await syncNotifications(user.id);
    return result;
  },
  { status: 201 },
);
