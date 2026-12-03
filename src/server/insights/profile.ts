import "server-only";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { localDay } from "./periods";

// The facts shown in the "Account" card on the Profile page.
//
// This file only READS the user. Changing the name or password goes through
// updateUserName() and changePassword() in src/lib/auth/service.ts.
// The password hash is never selected.

export type AccountFacts = {
  name: string;
  email: string;
  isDemo: boolean; // true only for the seeded demo account
  memberSince: string; // YYYY-MM-DD, the day the account was created
  itemsAdded: number; // every food item ever added, including finished and deleted ones
  recordsMade: number; // eaten and wasted records together
};

export async function getAccountFacts(userId: string): Promise<AccountFacts> {
  const [user, itemsAdded, eaten, wasted] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { name: true, email: true, isDemo: true, createdAt: true } }),
    db.foodItem.count({ where: { userId } }),
    db.consumptionRecord.count({ where: { userId } }),
    db.wasteRecord.count({ where: { userId } }),
  ]);
  if (!user) throw notFound("Account");
  return {
    name: user.name,
    email: user.email,
    isDemo: user.isDemo,
    memberSince: localDay(user.createdAt),
    itemsAdded,
    recordsMade: eaten + wasted,
  };
}
