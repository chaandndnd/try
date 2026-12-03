import "server-only";
import { z } from "zod";

// Environment variables, validated once when the server starts.
//
// The app needs NO .env file: every value has a default. A .env file or a real
// environment variable can override them (see .env.example).
//
// Keep the DATABASE_URL default in step with scripts/env.mjs.

const DEFAULT_DATABASE_URL = "file:./dev.db"; // resolved next to prisma/schema.prisma

const schema = z.object({
  DATABASE_URL: z.string().min(1).default(DEFAULT_DATABASE_URL),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  // Attempts allowed per minute: per account for login, whole app for sign-up.
  AUTH_RATE_LIMIT: z.coerce.number().int().min(1).max(100_000).default(10),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

const parsed = schema.safeParse({
  DATABASE_URL: process.env.DATABASE_URL || undefined,
  SESSION_TTL_DAYS: process.env.SESSION_TTL_DAYS || undefined,
  AUTH_RATE_LIMIT: process.env.AUTH_RATE_LIMIT || undefined,
  NODE_ENV: process.env.NODE_ENV || undefined,
});

if (!parsed.success) {
  // Names only: never print the values of environment variables.
  const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid environment variable(s): ${names}. See .env.example.`);
}

export const env = parsed.data;

// Prisma reads DATABASE_URL from the environment, so make the default visible to it.
process.env.DATABASE_URL = env.DATABASE_URL;
