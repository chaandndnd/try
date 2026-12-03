import { Info } from "lucide-react";
import { FRESHNESS_DISCLAIMER } from "@/lib/freshness";
import { cn } from "@/lib/utils";

// Shown wherever freshness labels appear. The app tracks dates; it never
// tells anyone that food is safe to eat.

export function SafetyNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 text-xs leading-relaxed text-muted-foreground", className)}>
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{FRESHNESS_DISCLAIMER}</span>
    </p>
  );
}
