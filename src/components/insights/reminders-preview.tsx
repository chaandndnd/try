import { Bell } from "lucide-react";
import Link from "next/link";
import { formatDayMonth } from "@/lib/dates";
import { localDay } from "@/server/insights/periods";
import type { ReminderPreview } from "@/server/insights/reminders";

// The Dashboard's reminders preview: the newest unread expiry reminders.
// Every row opens the Notifications page, where they can be marked as read.

export function RemindersPreview({ reminders }: { reminders: ReminderPreview[] }) {
  return (
    <ul className="-mx-2 space-y-0.5">
      {reminders.map((reminder) => (
        <li key={reminder.id}>
          <Link
            href="/notifications"
            className="flex items-start gap-3 rounded-2xl px-2 py-2.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-oat/70 text-terracotta-deep">
              <Bell className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{reminder.title}</span>
              {/* No "block" here: it would switch off the two-line clamp. */}
              <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {reminder.message}
              </span>
            </span>
            <span className="shrink-0 pt-0.5 text-xs text-muted-foreground">
              {formatDayMonth(localDay(new Date(reminder.createdAt)))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
