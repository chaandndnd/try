"use client";

import { Check, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";

// The two buttons on the Notifications page.
//
//   <MarkReadButton id=... />   PATCH /api/notifications/[id]
//   <MarkAllReadButton />       POST  /api/notifications/read-all
//
// After either one, router.refresh() makes the server render the page again,
// so the list AND the unread badge in the navigation show the new count.

export function MarkReadButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function markRead() {
    setPending(true);
    try {
      await api(`/api/notifications/${id}`, { method: "PATCH" });
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
      setPending(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={markRead} disabled={pending} aria-label={`Mark as read: ${title}`}>
      <Check aria-hidden="true" />
      Mark as read
    </Button>
  );
}

export function MarkAllReadButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function markAllRead() {
    setPending(true);
    try {
      await api("/api/notifications/read-all", { method: "POST" });
      toast.success("All reminders marked as read");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant="outline" onClick={markAllRead} disabled={pending}>
      <CheckCheck aria-hidden="true" />
      Mark all as read
    </Button>
  );
}
