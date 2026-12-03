import { apiRoute, readJson } from "@/lib/api";
import { addShoppingItem, listShopping, shoppingInputSchema } from "@/server/rescue/shopping";

// GET /api/shopping   -> { data: { pending: ShoppingItemDto[], purchased: ShoppingItemDto[] } }
export const GET = apiRoute(async ({ user }) => {
  return listShopping(user.id);
});

// POST /api/shopping  { name, quantity?, unit?, category?, source?, note?, confirm? }
//   201 { data: { item } }
//   409 ALREADY_ON_LIST  the name is already pending
//   409 ALREADY_IN_STOCK the name matches stock; resend with confirm: true to add anyway
export const POST = apiRoute(
  async ({ req, user }) => {
    const input = await readJson(req, shoppingInputSchema);
    return { item: await addShoppingItem(user.id, input) };
  },
  { status: 201 },
);
