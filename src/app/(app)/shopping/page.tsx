import type { Metadata } from "next";
import { ShoppingAddForm } from "@/components/rescue/shopping-add-form";
import { ShoppingLists } from "@/components/rescue/shopping-list";
import { SuggestionsPanel } from "@/components/rescue/suggestions-panel";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { requireUser } from "@/lib/auth/session";
import { listShopping } from "@/server/rescue/shopping";
import { getSuggestions } from "@/server/rescue/suggestions";

export const metadata: Metadata = { title: "Smart Shopping Assistant" };

// The shopping list: add form (with the in-stock warning), what to buy, what
// was bought, and suggestions. The page only reads; every change goes through
// /api/shopping and then router.refresh().
export default async function ShoppingPage() {
  const user = await requireUser();
  const [{ pending, purchased }, suggestions] = await Promise.all([listShopping(user.id), getSuggestions(user.id)]);

  return (
    <>
      <PageHeader
        eyebrow="Shopping"
        title="Your shopping list"
        description="Add what you need. We will tell you if you already have it, and suggest what is running low."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0">
          <SectionCard title="Add an item">
            <ShoppingAddForm />
          </SectionCard>
          <div className="mt-6">
            <ShoppingLists pending={pending} purchased={purchased} />
          </div>
        </div>
        <SuggestionsPanel suggestions={suggestions} />
      </div>
    </>
  );
}
