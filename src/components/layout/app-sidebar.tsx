"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { DemoBadge } from "@/components/shared/demo-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LogoutButton } from "./logout-button";
import { NAV_ITEMS, isActive } from "./nav-items";

// Desktop navigation: a fixed column on the left (hidden below the lg width).

export type ShellUser = { name: string; email: string; isDemo: boolean };

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

export function NavLinks({
  unreadCount,
  onNavigate,
}: {
  unreadCount: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const showBadge = item.href === "/notifications" && unreadCount > 0;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex h-11 items-center gap-3 rounded-full px-4 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                active ? "bg-forest text-cream shadow-soft" : "text-ink/80 hover:bg-sage/70 hover:text-forest",
              )}
            >
              <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">{item.label}</span>
              {showBadge ? (
                <span
                  className={cn(
                    "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums",
                    active ? "bg-cream text-forest" : "bg-terracotta-deep text-white",
                  )}
                  aria-label={`${unreadCount} unread`}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function UserCard({ user }: { user: ShellUser }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-2.5">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sage text-sm font-semibold text-forest"
        aria-hidden="true"
      >
        {initials(user.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{user.name}</p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </div>
      <LogoutButton iconOnly />
    </div>
  );
}

export function AppSidebar({ user, unreadCount }: { user: ShellUser; unreadCount: number }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-border/70 bg-paper lg:flex">
      <div className="flex h-20 items-center px-7">
        <Logo href="/dashboard" />
      </div>
      <div className="px-4 pb-4">
        <Button asChild className="w-full" size="lg">
          <Link href="/inventory/new">
            <Plus aria-hidden="true" />
            Add food
          </Link>
        </Button>
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 py-2">
        <NavLinks unreadCount={unreadCount} />
      </nav>
      <div className="flex flex-col gap-3 p-4">
        {user.isDemo ? <DemoBadge /> : null}
        <UserCard user={user} />
      </div>
    </aside>
  );
}
