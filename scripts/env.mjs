// Built-in defaults, so the app runs with no .env file.
// A .env file (see .env.example) or a real environment variable overrides them.
//
// Keep DEFAULT_DATABASE_URL in step with src/lib/env.ts.

export const DEFAULT_DATABASE_URL = "file:./dev.db"; // resolved next to prisma/schema.prisma

export function withDefaults(env = process.env) {
  return {
    ...env,
    DATABASE_URL: env.DATABASE_URL || DEFAULT_DATABASE_URL,
    // The project pins Prisma 6 on purpose; hide its "update available" box.
    PRISMA_HIDE_UPDATE_MESSAGE: "1",
    // No usage data is sent anywhere.
    NEXT_TELEMETRY_DISABLED: "1",
    CHECKPOINT_DISABLE: "1",
  };
}
