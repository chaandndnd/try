import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileTabBar, MobileTopBar } from "@/components/layout/mobile-nav";
import { requireUser } from "@/lib/auth/session";
import { getUnreadCount, syncNotifications } from "@/server/pantry/notifications";

// The signed-in part of the app. Everything under (app)/ gets the sidebar
// (or the phone navigation) and is only reachable with a valid session.
//
// Note: a layout is NOT re-run on every navigation, so each page also calls
// requireUser() itself. The layout is the shell, not the security check.

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  // Create any expiry reminders that have become due, then count the unread ones.
  await syncNotifications(user.id);
  const unreadCount = await getUnreadCount(user.id);

  const shellUser = { name: user.name, email: user.email, isDemo: user.isDemo };

  return (
    <div className="min-h-dvh lg:pl-72">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-forest focus:px-4 focus:py-2 focus:text-sm focus:text-cream"
      >
        Skip to content
      </a>
      <AppSidebar user={shellUser} unreadCount={unreadCount} />
      <MobileTopBar user={shellUser} unreadCount={unreadCount} />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
        {children}
      </main>
      <MobileTabBar />
    </div>
  );
}
