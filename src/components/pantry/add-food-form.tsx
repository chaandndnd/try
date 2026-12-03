"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { toastActivity } from "@/components/shared/activity-toast";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, api, errorMessage } from "@/lib/api-client";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  STORAGE_LABELS,
  STORAGE_LOCATIONS,
  UNITS,
  UNIT_LABELS,
} from "@/lib/constants";
import type { ActivityResult } from "@/server/insights/events";
import type { InventoryItem } from "@/server/shared/inventory";

// The food item form. One component, two uses:
//
//   <FoodItemForm today={...} />                       Add food   -> POST  /api/food
//   <FoodItemForm today={...} item={...} ... />        Edit food  -> PATCH /api/food/[id]
//
// The form only collects text. The server checks everything (the same Zod
// rules for both uses) and sends back one message per field, which is shown
// under that field.

type Values = {
  name: string;
  category: string;
  quantity: string;
  unit: string;
  purchaseDate: string;
  expiryDate: string;
  storageLocation: string;
  priceInr: string;
  notes: string;
};

function blankValues(today: string): Values {
  return {
    name: "",
    category: "",
    quantity: "1",
    unit: "pcs",
    purchaseDate: today,
    expiryDate: "",
    storageLocation: "REFRIGERATOR",
    priceInr: "",
    notes: "",
  };
}

function valuesFromItem(item: InventoryItem): Values {
  return {
    name: item.name,
    category: item.category,
    quantity: String(item.quantity),
    unit: item.unit,
    purchaseDate: item.purchaseDate,
    expiryDate: item.expiryDate,
    storageLocation: item.storageLocation,
    priceInr: String(item.priceInr),
    notes: item.notes ?? "",
  };
}

export function FoodItemForm({
  today,
  item,
  canEditQuantity = true,
}: {
  today: string; // YYYY-MM-DD, from the server
  item?: InventoryItem; // given when editing
  canEditQuantity?: boolean; // false once the item has eaten or wasted records
}) {
  const router = useRouter();
  const editing = item !== undefined;
  const quantityLocked = editing && !canEditQuantity;
  const [values, setValues] = useState<Values>(() => (item ? valuesFromItem(item) : blankValues(today)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  function update(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  /** The text boxes turned into the JSON the API expects. */
  function requestBody() {
    return {
      name: values.name,
      category: values.category || undefined,
      // A locked quantity is left out, so the server keeps what is stored.
      quantity: quantityLocked || values.quantity === "" ? undefined : Number(values.quantity),
      unit: values.unit,
      purchaseDate: values.purchaseDate,
      expiryDate: values.expiryDate,
      storageLocation: values.storageLocation,
      priceInr: values.priceInr === "" ? 0 : Number(values.priceInr),
      notes: values.notes || undefined,
    };
  }

  async function save() {
    const name = values.name.trim();
    if (item) {
      await api(`/api/food/${item.id}`, { method: "PATCH", body: requestBody() });
      toast.success(`${name} saved`);
      router.push(`/inventory/${item.id}`);
    } else {
      const result = await api<{ activity: ActivityResult }>("/api/food", { method: "POST", body: requestBody() });
      toastActivity(`${name} added to your inventory`, result.activity);
      router.push("/inventory");
    }
    // Server-rendered numbers (lists, the reminder badge) are read again.
    router.refresh();
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setErrors({});
    try {
      await save();
    } catch (error) {
      if (error instanceof ApiClientError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
        toast.error("Please check the highlighted fields.");
      } else {
        toast.error(errorMessage(error));
      }
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
      <FormField label="Name" htmlFor="name" error={errors.name} className="sm:col-span-2">
        <Input
          id="name"
          placeholder="Milk"
          value={values.name}
          onChange={(event) => update("name", event.target.value)}
          aria-invalid={!!errors.name}
          autoFocus={!editing}
        />
      </FormField>

      <FormField label="Category" htmlFor="category" error={errors.category}>
        <Select value={values.category} onValueChange={(value) => update("category", value)}>
          <SelectTrigger id="category" aria-invalid={!!errors.category}>
            <SelectValue placeholder="Choose a category" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((category) => (
              <SelectItem key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="Stored in" htmlFor="storageLocation" error={errors.storageLocation}>
        <Select value={values.storageLocation} onValueChange={(value) => update("storageLocation", value)}>
          <SelectTrigger id="storageLocation" aria-invalid={!!errors.storageLocation}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STORAGE_LOCATIONS.map((location) => (
              <SelectItem key={location} value={location}>
                {STORAGE_LABELS[location]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField
        label="Quantity"
        htmlFor="quantity"
        error={errors.quantity}
        hint={
          quantityLocked
            ? "Locked, because some of this item has been recorded as eaten or wasted. Stock now changes only through those records."
            : editing
              ? "You can correct this until you record some of it as eaten or wasted."
              : undefined
        }
      >
        <Input
          id="quantity"
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={values.quantity}
          onChange={(event) => update("quantity", event.target.value)}
          aria-invalid={!!errors.quantity}
          disabled={quantityLocked}
        />
      </FormField>

      <FormField label="Unit" htmlFor="unit" error={errors.unit}>
        <Select value={values.unit} onValueChange={(value) => update("unit", value)}>
          <SelectTrigger id="unit" aria-invalid={!!errors.unit}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UNITS.map((unit) => (
              <SelectItem key={unit} value={unit}>
                {unit} <span className="text-muted-foreground">({UNIT_LABELS[unit]})</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="Purchase date" htmlFor="purchaseDate" error={errors.purchaseDate}>
        <Input
          id="purchaseDate"
          type="date"
          value={values.purchaseDate}
          max={today}
          onChange={(event) => update("purchaseDate", event.target.value)}
          aria-invalid={!!errors.purchaseDate}
        />
      </FormField>

      <FormField label="Expiry date" htmlFor="expiryDate" error={errors.expiryDate}>
        <Input
          id="expiryDate"
          type="date"
          value={values.expiryDate}
          min={values.purchaseDate || undefined}
          onChange={(event) => update("expiryDate", event.target.value)}
          aria-invalid={!!errors.expiryDate}
        />
      </FormField>

      <FormField
        label="Estimated price (₹)"
        htmlFor="priceInr"
        error={errors.priceInr}
        hint="What you paid for the quantity you bought. Used to estimate savings."
      >
        <Input
          id="priceInr"
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="0"
          value={values.priceInr}
          onChange={(event) => update("priceInr", event.target.value)}
          aria-invalid={!!errors.priceInr}
        />
      </FormField>

      <FormField label="Notes" htmlFor="notes" error={errors.notes} optional className="sm:col-span-2">
        <Textarea
          id="notes"
          placeholder="Opened on Sunday, top shelf…"
          value={values.notes}
          onChange={(event) => update("notes", event.target.value)}
          aria-invalid={!!errors.notes}
        />
      </FormField>

      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : editing ? "Save changes" : "Add to inventory"}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
