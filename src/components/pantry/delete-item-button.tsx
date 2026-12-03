"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";

// The Delete button on an item's page. It asks first, then calls
// DELETE /api/food/[id] and goes back to the inventory.
//
// Deleting hides the item; the server keeps the row and its eaten and wasted
// records, so past analytics, savings and points do not change.

export function DeleteItemButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();

  async function deleteItem() {
    try {
      await api(`/api/food/${id}`, { method: "DELETE" });
      toast.success(`${name} deleted`);
      router.push("/inventory");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive">
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      }
      title={`Delete ${name}?`}
      description="It will be removed from your inventory. Anything you already recorded as eaten or wasted stays in your analytics, estimated savings and points."
      confirmLabel="Delete"
      cancelLabel="Keep it"
      onConfirm={deleteItem}
    />
  );
}
