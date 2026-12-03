import type { Metadata } from "next";
import { FoodItemForm } from "@/components/pantry/add-food-form";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { requireUser } from "@/lib/auth/session";
import { todayIso } from "@/lib/dates";

// /inventory/new: the Add food form. The form itself is shared with the
// Edit page (src/components/pantry/add-food-form.tsx).

export const metadata: Metadata = { title: "Add food" };

export default async function AddFoodPage() {
  await requireUser();
  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Add food"
        description="Record what you bought and the date on the pack. gudfood. does the remembering."
      />
      <SectionCard className="max-w-3xl">
        <FoodItemForm today={todayIso()} />
      </SectionCard>
    </>
  );
}
