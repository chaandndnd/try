"use client";

import { Lightbulb, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";
import { formatAmount } from "@/lib/format";
import type { Suggestion } from "@/server/rescue/suggestions";

// "You might need": low-stock and recently finished items. One click adds the
// suggestion to the list (source SUGGESTED). It is sent with confirm: true
// because the user chose it on purpose, even when a little is still in stock.

export function SuggestionsPanel({ suggestions }: { suggestions: Suggestion[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState<string | null>(null);

  async function add(suggestion: Suggestion) {
    setAdding(suggestion.name);
    try {
      await api("/api/shopping", {
        method: "POST",
        body: {
          name: suggestion.name,
          quantity: suggestion.quantity,
          unit: suggestion.unit,
          category: suggestion.category,
          source: "SUGGESTED",
          confirm: true,
        },
      });
      toast.success(`${suggestion.name} added to your list`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAdding(null);
    }
  }

  return (
    <section className="surface p-5 sm:p-6" aria-labelledby="suggestions-heading">
      <h2 id="suggestions-heading" className="text-xl">
        You might need
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">Running low, or finished in the last two weeks.</p>
      {suggestions.length > 0 ? (
        <ul className="divide-y divide-border" data-testid="suggestions">
          {suggestions.map((suggestion) => (
            <li key={suggestion.name} className="flex items-center gap-3 py-3" data-testid="suggestion">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{suggestion.name}</p>
                <p className="text-xs text-muted-foreground">
                  {suggestion.detail} · usually {formatAmount(suggestion.quantity, suggestion.unit)}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={adding === suggestion.name}
                onClick={() => add(suggestion)}
                aria-label={`Add ${suggestion.name} to the list`}
              >
                <Plus aria-hidden="true" />
                Add
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Lightbulb}
          title="Nothing to suggest"
          description="When something runs low or you finish it, it shows up here."
          className="py-8"
        />
      )}
    </section>
  );
}
