"use client";

import { Trash2, Utensils } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { toastActivity } from "@/components/shared/activity-toast";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, api, errorMessage } from "@/lib/api-client";
import { WASTE_REASONS, WASTE_REASON_LABELS } from "@/lib/constants";
import { formatAmount } from "@/lib/format";
import type { ActivityResult } from "@/server/insights/events";
import type { InventoryItem } from "@/server/shared/inventory";

// The "I ate this" and "I wasted this" buttons on an item's page, each with
// its small form in a dialog.
//
//   kind="eat"    -> POST /api/consumption  { foodItemId, quantity, date }
//   kind="waste"  -> POST /api/waste        { foodItemId, quantity, date, reason, note? }
//
// The server does the arithmetic and every check. This component collects
// the values, shows the server's message under the right field, and after a
// success asks the page to read its data again (router.refresh), so the
// stock, the history and the reminder badge all update.

type Kind = "eat" | "waste";
type Values = { quantity: string; date: string; reason: string; note: string };
type RecordResponse = { item: InventoryItem; recordId: string; activity: ActivityResult };

const COPY = {
  eat: {
    button: "I ate this",
    title: (name: string) => `You ate some ${name}`,
    description: "Record how much was eaten. It comes off your stock.",
    submit: "Record as eaten",
    path: "/api/consumption",
  },
  waste: {
    button: "I wasted this",
    title: (name: string) => `Some ${name} was wasted`,
    description: "Record how much was thrown away and why. It comes off your stock and earns no points.",
    submit: "Record as wasted",
    path: "/api/waste",
  },
} as const;

export function RecordDialog({
  kind,
  item,
  today,
}: {
  kind: Kind;
  item: Pick<InventoryItem, "id" | "name" | "quantity" | "unit" | "purchaseDate">;
  today: string; // YYYY-MM-DD, from the server
}) {
  const router = useRouter();
  const copy = COPY[kind];
  // The form starts with "all of it, today": the most common thing to record.
  const startingValues = (): Values => ({ quantity: String(item.quantity), date: today, reason: "", note: "" });

  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Values>(startingValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  function onOpenChange(next: boolean) {
    if (next) {
      // Opening again starts from the current stock, not from old input.
      setValues(startingValues());
      setErrors({});
    }
    setOpen(next);
  }

  function update(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  function requestBody() {
    const shared = {
      foodItemId: item.id,
      quantity: values.quantity === "" ? undefined : Number(values.quantity),
      date: values.date,
    };
    if (kind === "eat") return shared;
    return { ...shared, reason: values.reason || undefined, note: values.note || undefined };
  }

  function announce(result: RecordResponse) {
    const amount = formatAmount(Number(values.quantity), item.unit);
    const finished = result.item.status === "FINISHED" ? " That was the last of it." : "";
    const message =
      kind === "eat" ? `Ate ${amount} of ${item.name}.${finished}` : `Recorded ${amount} of ${item.name} as wasted.${finished}`;
    toastActivity(message, result.activity);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setErrors({});
    try {
      const result = await api<RecordResponse>(copy.path, { method: "POST", body: requestBody() });
      announce(result);
      setOpen(false);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      setPending(false);
    }
  }

  // Two dialogs live on one page, so each field id carries the dialog's kind.
  const id = (field: string) => `${kind}-${field}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant={kind === "eat" ? "default" : "outline"}>
          {kind === "eat" ? <Utensils aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
          {copy.button}
        </Button>
      </DialogTrigger>
      <DialogContent className="gap-5 rounded-3xl p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl leading-snug">{copy.title(item.name)}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormField
            label={`Quantity (${item.unit})`}
            htmlFor={id("quantity")}
            error={errors.quantity}
            hint={`${formatAmount(item.quantity, item.unit)} left in stock.`}
          >
            <Input
              id={id("quantity")}
              type="number"
              inputMode="decimal"
              min="0"
              max={item.quantity}
              step="any"
              value={values.quantity}
              onChange={(event) => update("quantity", event.target.value)}
              aria-invalid={!!errors.quantity}
            />
          </FormField>

          <FormField label="Date" htmlFor={id("date")} error={errors.date}>
            <Input
              id={id("date")}
              type="date"
              min={item.purchaseDate}
              max={today}
              value={values.date}
              onChange={(event) => update("date", event.target.value)}
              aria-invalid={!!errors.date}
            />
          </FormField>

          {kind === "waste" ? (
            <>
              <FormField label="Reason" htmlFor={id("reason")} error={errors.reason}>
                <Select value={values.reason} onValueChange={(value) => update("reason", value)}>
                  <SelectTrigger id={id("reason")} aria-invalid={!!errors.reason}>
                    <SelectValue placeholder="Choose a reason" />
                  </SelectTrigger>
                  <SelectContent>
                    {WASTE_REASONS.map((reason) => (
                      <SelectItem key={reason} value={reason}>
                        {WASTE_REASON_LABELS[reason]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Note" htmlFor={id("note")} error={errors.note} optional>
                <Textarea
                  id={id("note")}
                  placeholder="Forgot it at the back of the fridge…"
                  value={values.note}
                  onChange={(event) => update("note", event.target.value)}
                  aria-invalid={!!errors.note}
                  className="min-h-20"
                />
              </FormField>
            </>
          ) : null}

          <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : copy.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
