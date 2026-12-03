import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FoodItemForm } from "@/components/pantry/add-food-form";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { requireUser } from "@/lib/auth/session";
import { todayIso } from "@/lib/dates";
import { readId } from "@/server/pantry/ids";
import { findItemDetail } from "@/server/pantry/queries";

// /inventory/[id]/edit: the same form as Add food, filled in with the item.
// An item the signed-in user does not have shows the not-found page.

export const metadata: Metadata = { title: "Edit food" };

export default async function EditItemPage(props: PageProps<"/inventory/[id]/edit">) {
  const user = await requireUser();
  const id = readId((await props.params).id);
  const detail = id ? await findItemDetail(user.id, id) : null;
  if (!detail) notFound();

  return (
    <>
      <Link
        href={`/inventory/${detail.item.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to {detail.item.name}
      </Link>
      <PageHeader
        eyebrow="Inventory"
        title={`Edit ${detail.item.name}`}
        description="Correct anything you entered. Changing the expiry date updates its freshness and its reminder."
      />
      <SectionCard className="max-w-3xl">
        <FoodItemForm today={todayIso()} item={detail.item} canEditQuantity={detail.canEditQuantity} />
      </SectionCard>
    </>
  );
}
