import "server-only";
import "./env"; // must run first: it supplies the default DATABASE_URL
import { PrismaClient } from "@prisma/client";

// One PrismaClient for the whole server. In development Next.js reloads
// modules on every edit, so the client is parked on globalThis to avoid
// opening a new database connection each time.

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    // SQLite allows one writer at a time. Let a transaction wait up to 10
    // seconds for its turn instead of failing after the default 2.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

export type { Prisma } from "@prisma/client";
