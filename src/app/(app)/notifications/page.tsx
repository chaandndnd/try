import { BellOff, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FinishedBadge } from "@/components/pantry/finished-badge";
import { MarkAllReadButton, MarkReadButton } from "@/components/pantry/notification-buttons";
import { EmptyState } from "@/components/shared/empty-state";
import { FoodImage } from "@/components/shared/food-image";
import { FreshnessBadge } from "@/components/shared/freshness-badge";
import { PageHeader } from "@/components/shared/page-header";
import { SafetyNote } from "@/components/shared/safety-note";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDate, todayIso } from "@/lib/dates";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listNotifications, syncNotifications, type NotificationRow } from "@/server/pantry/notifications";

// /notifications: the expiry reminders.
//
// Reminders are written by syncNotifications() from the dates the user
// entered (see src/server/pantry/notifications.ts). This page makes sure
// they are up to date, then lists them: unread first, then the read ones.
// Each reminder links to its item.

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  await syncNotifications(user.id);
  const reminders = await listNotifications(user.id);
  const unread = reminders.filter((reminder) => reminder.readAt === null);
  const read = reminders.filter((reminder) => reminder.readAt !== null);

  return (
    <>
      <PageHeader
        eyebrow="Notifications"
        title="Expiry reminders"
        description={
          unread.length > 0
            ? `You have ${pluralize(unread.length, "unread reminder")}. Open one to see the item and record what you did with it.`
            : "Nothing new. A reminder appears when something you track gets within a week of its expiry date."
        }
        actions={unread.length > 0 ? <MarkAllReadButton /> : undefined}
      />

      {reminders.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={BellOff}
            title="No reminders yet"
            description="Add food with its expiry date. gudfood. reminds you a week before, 3 days before, the day before, on the day, and once the date has passed."
            action={
              <Button asChild>
                <Link href="/inventory/new">Add food</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {unread.length > 0 ? (
            <SectionCard title="New" description={pluralize(unread.length, "unread reminder")}>
              <ReminderList reminders={unread} label="Unread reminders" />
            </SectionCard>
          ) : null}
          {read.length > 0 ? (
            <SectionCard title="Earlier" description="Reminders you have already read.">
              <ReminderList reminders={read} label="Read reminders" />
            </SectionCard>
          ) : null}
          <SafetyNote className="mt-2" />
        </div>
      )}
    </>
  );
}

function ReminderList({ reminders, label }: { reminders: NotificationRow[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-border/70">
      {reminders.map((reminder) => (
        <li key={reminder.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
          <ReminderBody reminder={reminder} />
          {reminder.readAt === null ? (
            <div className="shrink-0 pl-[4.5rem] sm:pl-0">
              <MarkReadButton id={reminder.id} title={reminder.title} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The photo, the reminder text and where the item stands today. The title links to the item. */
function ReminderBody({ reminder }: { reminder: NotificationRow }) {
  const isUnread = reminder.readAt === null;
  return (
    <div className="flex min-w-0 flex-1 items-start gap-4">
      <FoodImage
        name={reminder.foodItemName}
        category={reminder.foodItemCategory}
        className="size-14 rounded-2xl"
        sizes="56px"
      />
      <div className="min-w-0 flex-1">
        <Link
          href={`/inventory/${reminder.foodItemId}`}
          className={cn(
            "group inline-flex max-w-full items-start gap-1 rounded-md text-[0.95rem] leading-snug outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            isUnread ? "font-semibold text-foreground" : "font-medium text-foreground/80",
          )}
        >
          {isUnread ? (
            <span className="mt-[0.4rem] mr-1 size-2 shrink-0 rounded-full bg-terracotta-deep" aria-hidden="true" />
          ) : null}
          {/* Phones: the title wraps (two lines at most). Wider screens: one line.
              A very long name with no spaces may break anywhere, so the page never scrolls sideways. */}
          <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere] underline-offset-4 group-hover:underline sm:line-clamp-1">
            {reminder.title}
          </span>
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{reminder.message}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          {reminder.foodItemStatus === "FINISHED" ? (
            <FinishedBadge className="bg-muted" />
          ) : (
            <FreshnessBadge daysLeft={reminder.daysLeft} showDays />
          )}
          <span>Reminder from {formatDate(todayIso(new Date(reminder.createdAt)))}</span>
        </p>
      </div>
    </div>
  );
}
