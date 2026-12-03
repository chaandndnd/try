"use client";

import { Bell, Menu, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { DemoBadge } from "@/components/shared/demo-badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { NavLinks, UserCard, type ShellUser } from "./app-sidebar";
import { NAV_ITEMS, isActive } from "./nav-items";

// Phone and tablet navigation (shown below the lg width):
//   - a top bar with the logo, the notification bell and a full menu
//   - a bottom tab bar with the four main sections and an Add button

export function MobileTopBar({ user, unreadCount }: { user: ShellUser; unreadCount: number }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/70 bg-cream/90 px-4 backdrop-blur lg:hidden">
      <Logo href="/dashboard" />
      <div className="flex items-center gap-1">
        <Button asChild variant="ghost" size="icon" className="relative">
          <Link href="/notifications" aria-label={`Notifications, ${unreadCount} unread`}>
            <Bell aria-hidden="true" />
            {unreadCount > 0 ? (
              <span className="absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-terracotta-deep px-1 text-[0.625rem] font-semibold text-white tabular-nums">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </Link>
        </Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="flex w-80 max-w-[88vw] flex-col gap-0 bg-paper p-0">
            <SheetHeader className="px-6 pt-6 pb-2 text-left">
              <SheetTitle>
                <Logo href={null} />
              </SheetTitle>
              <SheetDescription className="sr-only">Main menu</SheetDescription>
            </SheetHeader>
            <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 py-3">
              <NavLinks unreadCount={unreadCount} onNavigate={() => setOpen(false)} />
            </nav>
            <div className="flex flex-col gap-3 p-4">
              {user.isDemo ? <DemoBadge /> : null}
              <UserCard user={user} />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  const tabs = NAV_ITEMS.filter((item) => item.tab);
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);

  const tab = (item: (typeof tabs)[number]) => {
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[0.6875rem] font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          active ? "text-forest" : "text-ink/60",
        )}
      >
        <span
          className={cn(
            "flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-200",
            active && "bg-sage",
          )}
        >
          <item.icon className="size-5" aria-hidden="true" />
        </span>
        {item.shortLabel ?? item.label}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-paper/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
    >
      <div className="mx-auto flex max-w-md items-end">
        {left.map(tab)}
        <div className="flex flex-1 justify-center">
          <Link
            href="/inventory/new"
            aria-label="Add food"
            className="-mt-6 flex size-14 items-center justify-center rounded-full bg-forest text-cream shadow-lift transition-transform duration-200 outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Plus className="size-6" aria-hidden="true" />
          </Link>
        </div>
        {right.map(tab)}
      </div>
    </nav>
  );
}
