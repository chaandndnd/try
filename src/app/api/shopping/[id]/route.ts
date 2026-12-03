import { apiRoute, readJson } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { idSchema } from "@/lib/validation";
import { deleteShoppingItem, shoppingUpdateSchema, updateShoppingItem } from "@/server/rescue/shopping";

/** An id that could never exist (empty, or over 64 characters) is "not found", not a 400. */
function itemId(raw: string): string {
  const parsed = idSchema.safeParse(raw);
  if (!parsed.success) throw notFound("Shopping item");
  return parsed.data;
}

// PATCH /api/shopping/[id]  { quantity?, unit?, note?, status?: "PENDING" | "PURCHASED" }
//   -> { data: { item, activity } }. Marking purchased can earn points (activity).
export const PATCH = apiRoute<{ id: string }>(async ({ req, params, user }) => {
  const id = itemId(params.id);
  const input = await readJson(req, shoppingUpdateSchema);
  return updateShoppingItem(user.id, id, input);
});

// DELETE /api/shopping/[id]  -> { data: null }
export const DELETE = apiRoute<{ id: string }>(async ({ params, user }) => {
  await deleteShoppingItem(user.id, itemId(params.id));
  return null;
});
