"use client";

import { RotateCcw, ShoppingBasket, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { toastActivity } from "@/components/shared/activity-toast";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api-client";
import { formatDayMonth } from "@/lib/dates";
import { formatQuantity } from "@/lib/format";
import type { ShoppingItemDto } from "@/server/rescue/shopping";

// The two parts of the shopping list: "To buy" (pending) and "Bought"
// (purchased). Every change is a request to /api/shopping/[id] followed by
// router.refresh(), so the server stays the single source of truth.

type Activity = { pointsAwarded: number; unlocked: { code: string; title: string }[] };

function useShoppingActions() {
  const router = useRouter();

  async function change(id: string, body: Record<string, unknown>, successMessage?: string) {
    try {
      const result = await api<{ activity: Activity }>(`/api/shopping/${id}`, { method: "PATCH", body });
      if (successMessage) toastActivity(successMessage, result.activity);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/shopping/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return { change, remove };
}

function DeleteButton({ item, onDelete }: { item: ShoppingItemDto; onDelete: () => Promise<void> }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="icon" aria-label={`Delete ${item.name}`}>
          <Trash2 aria-hidden="true" />
        </Button>
      }
      title={`Delete ${item.name}?`}
      description="It will be removed from your shopping list."
      confirmLabel="Delete"
      onConfirm={onDelete}
    />
  );
}

/** The quantity box: edit it and press Enter or click away to save. */
function QuantityInput({ item, onSave }: { item: ShoppingItemDto; onSave: (quantity: number) => Promise<void> }) {
  const [value, setValue] = useState(formatQuantity(item.quantity));

  async function save() {
    const quantity = Number(value);
    if (value === "" || !Number.isFinite(quantity) || quantity <= 0) {
      toast.error("Quantity must be more than 0");
      setValue(formatQuantity(item.quantity));
      return;
    }
    if (quantity !== item.quantity) await onSave(quantity);
  }

  return (
    <div className="flex items-center gap-1.5">
      <Input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value}
        aria-label={`Quantity of ${item.name}`}
        onChange={(event) => setValue(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="h-9 w-20"
      />
      <span className="text-sm text-muted-foreground">{item.unit}</span>
    </div>
  );
}

function PendingRow({ item }: { item: ShoppingItemDto }) {
  const { change, remove } = useShoppingActions();
  return (
    <li className="flex items-center gap-3 py-3" data-testid="pending-item">
      <Checkbox
        aria-label={`Mark ${item.name} as purchased`}
        onCheckedChange={() => change(item.id, { status: "PURCHASED" }, `${item.name} marked as bought`)}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{item.name}</p>
        {item.inStockWhenAdded ? (
          <p className="text-xs text-muted-foreground">You already had some when you added this</p>
        ) : null}
      </div>
      <QuantityInput key={item.quantity} item={item} onSave={(quantity) => change(item.id, { quantity })} />
      <DeleteButton item={item} onDelete={() => remove(item.id)} />
    </li>
  );
}

function PurchasedRow({ item }: { item: ShoppingItemDto }) {
  const { change, remove } = useShoppingActions();
  return (
    <li className="flex items-center gap-3 py-3" data-testid="purchased-item">
      <div className="min-w-0 flex-1">
        <p className="truncate text-muted-foreground line-through">{item.name}</p>
        <p className="text-xs text-muted-foreground">
          {formatQuantity(item.quantity)} {item.unit}
          {item.purchasedAt ? ` · bought ${formatDayMonth(item.purchasedAt.slice(0, 10))}` : ""}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={() => change(item.id, { status: "PENDING" })}>
        <RotateCcw aria-hidden="true" />
        Undo
      </Button>
      <DeleteButton item={item} onDelete={() => remove(item.id)} />
    </li>
  );
}

export function ShoppingLists({ pending, purchased }: { pending: ShoppingItemDto[]; purchased: ShoppingItemDto[] }) {
  return (
    <>
      <section className="surface p-5 sm:p-6" aria-labelledby="to-buy-heading">
        <h2 id="to-buy-heading" className="mb-2 text-xl">
          To buy
        </h2>
        {pending.length > 0 ? (
          <ul className="divide-y divide-border">
            {pending.map((item) => (
              <PendingRow key={item.id} item={item} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={ShoppingBasket}
            title="Your list is empty"
            description="Add something above, or pick from the suggestions."
          />
        )}
      </section>

      {purchased.length > 0 ? (
        <section className="surface mt-6 p-5 sm:p-6" aria-labelledby="bought-heading">
          <h2 id="bought-heading" className="mb-2 text-xl">
            Bought
          </h2>
          <ul className="divide-y divide-border">
            {purchased.map((item) => (
              <PurchasedRow key={item.id} item={item} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
