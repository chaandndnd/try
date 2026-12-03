import { apiRoute, readJson } from "@/lib/api";
import { requireId } from "@/server/pantry/ids";
import { deleteItem, foodItemUpdateSchema, updateItem } from "@/server/pantry/items";
import { syncNotifications } from "@/server/pantry/notifications";
import { getItemDetail } from "@/server/pantry/queries";

// /api/food/[id]: one food item.
// An id that does not exist, an id that belongs to another user and an id
// that could not be a real one all answer 404, so nobody can find out which
// ids exist.

type Params = { id: string };
const WHAT = "Food item";

// GET /api/food/[id]
// -> { item, history, canEditQuantity, finishedAt }
export const GET = apiRoute<Params>(async ({ params, user }) => {
  return getItemDetail(user.id, requireId(params.id, WHAT));
});

// PATCH /api/food/[id]  the same fields as POST /api/food; quantity is optional
// -> { item: InventoryItem }
export const PATCH = apiRoute<Params>(async ({ req, params, user }) => {
  const id = requireId(params.id, WHAT);
  const input = await readJson(req, foodItemUpdateSchema);
  const item = await updateItem(user.id, id, input);
  // A new expiry date may put the item in a different reminder stage.
  await syncNotifications(user.id);
  return { item };
});

// DELETE /api/food/[id]  soft delete: the item is hidden, its records are kept
// -> { id }
export const DELETE = apiRoute<Params>(async ({ params, user }) => {
  const id = requireId(params.id, WHAT);
  await deleteItem(user.id, id);
  return { id };
});
