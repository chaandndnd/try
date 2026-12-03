import Link from "next/link";
import { cn } from "@/lib/utils";

// The gudfood. wordmark: lowercase serif with a terracotta full stop.

export function Logo({
  href = "/",
  className,
  size = "md",
}: {
  href?: string | null;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const mark = (
    <span
      className={cn(
        "font-heading font-semibold tracking-tight text-forest select-none",
        size === "sm" && "text-xl",
        size === "md" && "text-2xl",
        size === "lg" && "text-4xl",
        className,
      )}
    >
      gudfood<span className="text-terracotta">.</span>
    </span>
  );
  if (!href) return mark;
  return (
    <Link href={href} aria-label="gudfood. home" className="inline-flex rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {mark}
    </Link>
  );
}
