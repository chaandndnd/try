"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiClientError, api, errorMessage } from "@/lib/api-client";
import { UNITS } from "@/lib/constants";
import { describeDaysLeft } from "@/lib/dates";
import { formatAmount } from "@/lib/format";

// The "add to shopping list" form. If the name matches something already in
// stock the server answers 409 ALREADY_IN_STOCK; this form then shows what
// the user has and asks "Add anyway?", which sends the same request again
// with confirm: true.

type InStockMatch = { name: string; quantity: number; unit: string; daysLeft: number };

/** The server puts the matches in fields.items as JSON text. */
function readMatches(fields: Record<string, string>): InStockMatch[] {
  try {
    const parsed: unknown = JSON.parse(fields.items ?? "[]");
    return Array.isArray(parsed) ? (parsed as InStockMatch[]) : [];
  } catch {
    return [];
  }
}

export function ShoppingAddForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [warning, setWarning] = useState<InStockMatch[] | null>(null);

  async function send(confirm: boolean) {
    setPending(true);
    setErrors({});
    try {
      await api("/api/shopping", {
        method: "POST",
        body: {
          name,
          quantity: quantity === "" ? undefined : Number(quantity),
          unit,
          confirm: confirm || undefined,
        },
      });
      toast.success(`${name.trim()} added to your list`);
      setName("");
      setQuantity("1");
      setWarning(null);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "ALREADY_IN_STOCK") {
        setWarning(readMatches(error.fields));
      } else if (error instanceof ApiClientError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
      } else {
        toast.error(errorMessage(error));
      }
      setWarning((current) => (confirm ? null : current));
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(false);
  }

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="grid grid-cols-[6rem_1fr] gap-4 sm:grid-cols-[6rem_1fr_auto] sm:items-start">
        <FormField label="Item" htmlFor="shopping-name" error={errors.name} className="col-span-full">
          <Input
            id="shopping-name"
            placeholder="Milk"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors({});
            }}
            aria-invalid={!!errors.name}
            autoComplete="off"
          />
        </FormField>
        <FormField label="Quantity" htmlFor="shopping-quantity" error={errors.quantity}>
          <Input
            id="shopping-quantity"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            aria-invalid={!!errors.quantity}
          />
        </FormField>
        <FormField label="Unit" htmlFor="shopping-unit" error={errors.unit}>
          <Select value={unit} onValueChange={setUnit}>
            <SelectTrigger id="shopping-unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {UNITS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <div className="col-span-full sm:col-span-1 sm:pt-[1.625rem]">
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            <Plus aria-hidden="true" />
            Add to list
          </Button>
        </div>
      </form>

      <AlertDialog open={warning !== null} onOpenChange={(open) => !open && setWarning(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You already have this</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <ul className="mb-3 space-y-1" data-testid="in-stock-matches">
                  {(warning ?? []).map((match) => (
                    <li key={match.name} className="font-medium text-foreground">
                      {match.name}: {formatAmount(match.quantity, match.unit)} · {describeDaysLeft(match.daysLeft)}
                    </li>
                  ))}
                </ul>
                <p>Do you still want to add {name.trim() || "it"} to your shopping list?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                void send(true);
              }}
            >
              Add anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
