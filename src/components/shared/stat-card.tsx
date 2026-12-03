import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// One headline number, for example "Items expiring soon: 3".

const TONES = {
  default: { card: "bg-card", icon: "bg-sage text-forest" },
  forest: { card: "bg-forest text-cream border-forest", icon: "bg-cream/15 text-cream" },
  sage: { card: "bg-sage border-sage", icon: "bg-card/70 text-forest" },
  oat: { card: "bg-oat/60 border-oat", icon: "bg-card/70 text-terracotta-deep" },
  alert: { card: "bg-card", icon: "bg-terracotta-deep text-white" },
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const styles = TONES[tone];
  return (
    <div className={cn("surface flex flex-col justify-between gap-4 p-5", styles.card, className)}>
      <div className="flex items-start justify-between gap-3">
        <p className={cn("text-sm font-medium", tone === "forest" ? "text-cream/80" : "text-muted-foreground")}>
          {label}
        </p>
        {Icon ? (
          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", styles.icon)}>
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div>
        <p className="font-heading text-4xl leading-none font-medium tracking-tight tabular-nums">{value}</p>
        {hint ? (
          <p className={cn("mt-2 text-xs", tone === "forest" ? "text-cream/70" : "text-muted-foreground")}>{hint}</p>
        ) : null}
      </div>
    </div>
  );
}
