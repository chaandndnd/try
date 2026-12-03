"use client";

import { toast } from "sonner";

// Shows what an action earned. Pass the `activity` object that write APIs
// return (see ActivityResult in src/server/insights/events.ts).

export function toastActivity(
  message: string,
  activity?: { pointsAwarded: number; unlocked: { code: string; title: string }[] } | null,
) {
  const points = activity?.pointsAwarded ?? 0;
  toast.success(message, {
    description: points > 0 ? `+${points} eco points` : undefined,
  });
  for (const achievement of activity?.unlocked ?? []) {
    toast.success(`Achievement unlocked: ${achievement.title}`);
  }
}
