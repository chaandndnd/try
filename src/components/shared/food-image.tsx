import { Apple, Beef, Carrot, Cookie, CupSoda, Milk, Package, Wheat, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { Category } from "@/lib/constants";
import { photoForFood } from "@/lib/food-images";
import { cn } from "@/lib/utils";

// The picture for a food item: a photo chosen from its name or category, or
// a category icon on a warm tile when there is no photo.
//
// The parent decides the size, for example:
//   <FoodImage name="Milk" category="DAIRY" className="size-16 rounded-2xl" />

const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  FRUITS: Apple,
  VEGETABLES: Carrot,
  DAIRY: Milk,
  MEAT: Beef,
  GRAINS: Wheat,
  SNACKS: Cookie,
  BEVERAGES: CupSoda,
  OTHER: Package,
};

export function FoodImage({
  name,
  category,
  className,
  sizes = "160px",
}: {
  name: string;
  category?: string;
  className?: string;
  sizes?: string;
}) {
  const src = photoForFood(name, category);
  const Icon = CATEGORY_ICONS[(category as Category) ?? "OTHER"] ?? Package;
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-oat/55", className)}>
      {src ? (
        <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-terracotta-deep/80">
          <Icon className="size-[42%]" strokeWidth={1.5} aria-hidden="true" />
        </span>
      )}
    </div>
  );
}
