import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FoodImage } from "./food-image";

// A square photo tile with a caption underneath: the "ingredient card" look
// used for inventory grids and "Use these first".

export function FoodTile({
  name,
  category,
  caption,
  badge,
  href,
  className,
}: {
  name: string;
  category?: string;
  caption?: ReactNode;
  badge?: ReactNode;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="relative">
        <FoodImage name={name} category={category} className="aspect-square w-full rounded-2xl" sizes="220px" />
        {badge ? <div className="absolute top-2 left-2">{badge}</div> : null}
      </div>
      <div className="px-1 pt-2.5 pb-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        {caption ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{caption}</p> : null}
      </div>
    </>
  );
  const classes = cn("surface block rounded-3xl p-2", href && "lift outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className);
  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
