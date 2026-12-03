import {
  Bell,
  ChartColumn,
  ChefHat,
  House,
  Leaf,
  Refrigerator,
  ShoppingBasket,
  UserRound,
  type LucideIcon,
} from "lucide-react";

// The app's sections, in menu order. `tab: true` items also appear in the
// bottom bar on phones.

export type NavItem = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  tab?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: House, tab: true },
  { href: "/inventory", label: "Inventory", icon: Refrigerator, tab: true },
  { href: "/rescue", label: "Rescue My Food", shortLabel: "Rescue", icon: ChefHat, tab: true },
  { href: "/shopping", label: "Shopping", shortLabel: "Shop", icon: ShoppingBasket, tab: true },
  { href: "/eco", label: "Eco Points", icon: Leaf },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
