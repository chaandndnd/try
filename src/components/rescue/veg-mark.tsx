import { cn } from "@/lib/utils";

// The vegetarian / non-vegetarian mark used on Indian food packs: a square
// outline with a dot, green for vegetarian and red for non-vegetarian. The
// text label is always there for screen readers, so colour is not the only signal.

export function VegMark({ isVegetarian, className }: { isVegetarian: boolean; className?: string }) {
  const color = isVegetarian ? "border-[#2f7d3a]" : "border-[#b3392e]";
  const dot = isVegetarian ? "bg-[#2f7d3a]" : "bg-[#b3392e]";
  return (
    <span
      role="img"
      aria-label={isVegetarian ? "Vegetarian" : "Non-vegetarian"}
      title={isVegetarian ? "Vegetarian" : "Non-vegetarian"}
      className={cn("inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white", color, className)}
    >
      <span className={cn("size-2 rounded-full", dot)} />
    </span>
  );
}
