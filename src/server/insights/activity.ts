import "server-only";
import { WASTE_REASON_LABELS, type WasteReason } from "@/lib/constants";
import { formatDayMonth } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatAmount } from "@/lib/format";
import { dedupeKeys } from "./points";

// The "Recent activity" list on the Dashboard: the newest things the user
// did, of five kinds:
//
//   ITEM_ADDED    a food item was added
//   EATEN         a consumption record
//   WASTED        a waste record
//   POINTS        points that are not tied to one action (a zero-waste week)
//   ACHIEVEMENT   an achievement was unlocked
//
// Points earned BY an action (adding, eating, unlocking) are shown on that
// action's own line instead of as a second line, so one action is one entry.
// Entries are ordered by when they were written to the database.

export type ActivityKind = "ITEM_ADDED" | "EATEN" | "WASTED" | "POINTS" | "ACHIEVEMENT";

export type ActivityEntry = {
  id: string; // unique in the list
  kind: ActivityKind;
  title: string;
  detail: string | null;
  points: number; // points this entry earned (0 if none)
  at: string; // ISO timestamp
  href: string | null; // where the entry links to, if anywhere
};

/** Link to an item's page, unless the item has been deleted. */
function itemLink(item: { id: string; deletedAt: Date | null }): string | null {
  return item.deletedAt ? null : `/inventory/${item.id}`;
}

function eatenDetail(record: { beforeExpiry: boolean; rescued: boolean; daysLeft: number }): string {
  if (record.rescued) {
    return record.daysLeft === 0 ? "A rescue: used on its expiry date" : `A rescue: used with ${record.daysLeft} day${record.daysLeft === 1 ? "" : "s"} left`;
  }
  return record.beforeExpiry ? "Used before its expiry date" : "Used after its expiry date";
}

export async function getRecentActivity(userId: string, limit = 8): Promise<ActivityEntry[]> {
  // The newest `limit` of each kind is enough to find the newest `limit` overall.
  const newest = { orderBy: { createdAt: "desc" as const }, take: limit };
  const [items, eaten, wasted, weekAwards, unlocked] = await Promise.all([
    db.foodItem.findMany({ where: { userId, deletedAt: null }, ...newest }),
    db.consumptionRecord.findMany({
      where: { userId },
      include: { foodItem: { select: { id: true, name: true, unit: true, deletedAt: true } } },
      ...newest,
    }),
    db.wasteRecord.findMany({
      where: { userId },
      include: { foodItem: { select: { id: true, name: true, unit: true, deletedAt: true } } },
      ...newest,
    }),
    db.ecoPointsTransaction.findMany({ where: { userId, reason: "ZERO_WASTE_WEEK" }, ...newest }),
    db.userAchievement.findMany({
      where: { userId, unlockedAt: { not: null } },
      include: { achievement: true },
      orderBy: { unlockedAt: "desc" },
      take: limit,
    }),
  ]);

  // Look up the points each of those actions earned, by its dedupe key.
  const keys = [
    ...items.map((item) => dedupeKeys.itemAdded(item.id)),
    ...eaten.flatMap((record) => [dedupeKeys.consumed(record.id), dedupeKeys.rescue(record.id)]),
    ...unlocked.map((row) => dedupeKeys.achievement(row.achievement.code)),
  ];
  const paid = await db.ecoPointsTransaction.findMany({
    where: { userId, dedupeKey: { in: keys } },
    select: { dedupeKey: true, points: true },
  });
  const pointsByKey = new Map(paid.map((row) => [row.dedupeKey, row.points]));
  const pointsFor = (...wanted: string[]) => wanted.reduce((total, key) => total + (pointsByKey.get(key) ?? 0), 0);

  const entries: ActivityEntry[] = [
    ...items.map((item) => ({
      id: `item-${item.id}`,
      kind: "ITEM_ADDED" as const,
      title: `Added ${item.name}`,
      detail: `${formatAmount(item.initialQuantity, item.unit)}, expiry date ${formatDayMonth(item.expiryDate)}`,
      points: pointsFor(dedupeKeys.itemAdded(item.id)),
      at: item.createdAt.toISOString(),
      href: itemLink(item),
    })),
    ...eaten.map((record) => ({
      id: `eaten-${record.id}`,
      kind: "EATEN" as const,
      title: `Ate ${formatAmount(record.quantity, record.foodItem.unit)} of ${record.foodItem.name}`,
      detail: eatenDetail(record),
      points: pointsFor(dedupeKeys.consumed(record.id), dedupeKeys.rescue(record.id)),
      at: record.createdAt.toISOString(),
      href: itemLink(record.foodItem),
    })),
    ...wasted.map((record) => ({
      id: `wasted-${record.id}`,
      kind: "WASTED" as const,
      title: `Wasted ${formatAmount(record.quantity, record.foodItem.unit)} of ${record.foodItem.name}`,
      detail: `Reason: ${WASTE_REASON_LABELS[record.reason as WasteReason] ?? "Other"}`,
      points: 0,
      at: record.createdAt.toISOString(),
      href: itemLink(record.foodItem),
    })),
    ...weekAwards.map((award) => ({
      id: `points-${award.id}`,
      kind: "POINTS" as const,
      title: "Zero-waste week",
      // The dedupe key ends with the week's Monday: "ZERO_WASTE_WEEK:2026-11-02".
      detail: `Week of ${formatDayMonth(award.dedupeKey.slice(-10))}: 3 or more meals, nothing wasted`,
      points: award.points,
      at: award.createdAt.toISOString(),
      href: "/eco",
    })),
    ...unlocked.map((row) => ({
      id: `achievement-${row.id}`,
      kind: "ACHIEVEMENT" as const,
      title: `Unlocked ${row.achievement.title}`,
      detail: row.achievement.description,
      points: pointsFor(dedupeKeys.achievement(row.achievement.code)),
      at: (row.unlockedAt ?? row.updatedAt).toISOString(),
      href: "/eco",
    })),
  ];

  return entries.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, limit);
}
