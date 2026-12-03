import { ArrowLeft, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DeleteItemButton } from "@/components/pantry/delete-item-button";
import { FinishedBadge } from "@/components/pantry/finished-badge";
import { ItemHistory } from "@/components/pantry/item-history";
import { RecordDialog } from "@/components/pantry/record-dialog";
import { FoodImage } from "@/components/shared/food-image";
import { FreshnessBadge } from "@/components/shared/freshness-badge";
import { PageHeader } from "@/components/shared/page-header";
import { SafetyNote } from "@/components/shared/safety-note";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { CATEGORY_LABELS, STORAGE_LABELS } from "@/lib/constants";
import { describeDaysLeft, formatDate, todayIso } from "@/lib/dates";
import { formatAmount, formatInr } from "@/lib/format";
import { readId } from "@/server/pantry/ids";
import { findItemDetail } from "@/server/pantry/queries";
import { unitPrice } from "@/server/shared/inventory";

// /inventory/[id]: one food item with all its fields and its history.
//
// The item is looked up with the signed-in user's id. If that user has no
// such item (wrong id, deleted, or somebody else's) the not-found page is
// shown, the same in every case.

export const metadata: Metadata = { title: "Food item" };

export default async function ItemPage(props: PageProps<"/inventory/[id]">) {
  const user = await requireUser();
  const id = readId((await props.params).id);
  const detail = id ? await findItemDetail(user.id, id) : null;
  if (!detail) notFound();

  const { item, history, finishedAt } = detail;
  const finished = item.status === "FINISHED";
  const today = todayIso();

  return (
    <>
      <Link
        href="/inventory"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to inventory
      </Link>
      <PageHeader
        eyebrow={CATEGORY_LABELS[item.category]}
        title={item.name}
        description={`Kept in the ${STORAGE_LABELS[item.storageLocation].toLowerCase()}. Added on ${formatDate(todayIso(new Date(item.createdAt)))}.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/inventory/${item.id}/edit`}>
                <Pencil aria-hidden="true" />
                Edit
              </Link>
            </Button>
            <DeleteItemButton id={item.id} name={item.name} />
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <section className="surface p-3" aria-label="Stock">
          <div className="relative">
            <FoodImage
              name={item.name}
              category={item.category}
              className="aspect-[4/3] w-full rounded-2xl"
              sizes="(min-width: 1024px) 352px, 100vw"
            />
            <div className="absolute top-3 left-3">
              {finished ? <FinishedBadge /> : <FreshnessBadge freshness={item.freshness} />}
            </div>
          </div>
          <div className="px-3 pt-5 pb-3">
            <p className="eyebrow">Left in stock</p>
            <p className="mt-2 font-heading text-4xl leading-none font-medium tracking-tight tabular-nums">
              {finished ? "Nothing left" : formatAmount(item.quantity, item.unit)}
            </p>
            <p className="mt-2.5 text-sm text-muted-foreground">
              {finished
                ? `None of the ${formatAmount(item.initialQuantity, item.unit)} is left${finishedAt ? `. Finished on ${formatDate(todayIso(new Date(finishedAt)))}` : ""}.`
                : `of ${formatAmount(item.initialQuantity, item.unit)} bought · ${describeDaysLeft(item.daysLeft)}`}
            </p>
            {finished ? null : (
              <div className="mt-5 flex flex-wrap gap-2">
                <RecordDialog kind="eat" item={item} today={today} />
                <RecordDialog kind="waste" item={item} today={today} />
              </div>
            )}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard title="Details">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
              <Detail label="Category">{CATEGORY_LABELS[item.category]}</Detail>
              <Detail label="Stored in">{STORAGE_LABELS[item.storageLocation]}</Detail>
              <Detail label="Bought">{formatAmount(item.initialQuantity, item.unit)}</Detail>
              <Detail label="Purchase date">{formatDate(item.purchaseDate)}</Detail>
              <Detail label="Expiry date">
                {formatDate(item.expiryDate)}
                {finished ? null : (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {describeDaysLeft(item.daysLeft)}
                  </span>
                )}
              </Detail>
              <Detail label="Estimated price">
                {formatInr(item.priceInr)}
                <span className="block text-xs font-normal text-muted-foreground">
                  about {formatInr(unitPrice(item))} per {item.unit}
                </span>
              </Detail>
              <Detail label="Notes" className="col-span-2 sm:col-span-3">
                {item.notes ? (
                  <span className="font-normal whitespace-pre-line">{item.notes}</span>
                ) : (
                  <span className="font-normal text-muted-foreground">No notes</span>
                )}
              </Detail>
            </dl>
          </SectionCard>

          <SectionCard title="History" description="Each time some of this was eaten or wasted.">
            <ItemHistory history={history} unit={item.unit} />
          </SectionCard>
        </div>
      </div>

      <SafetyNote className="mt-6" />
    </>
  );
}

/** One labelled value in the Details card. */
function Detail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{children}</dd>
    </div>
  );
}
