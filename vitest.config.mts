import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit and database tests.  Run with:  npm run test
//
// Tests use their own SQLite file (tests/.tmp/test.db), created from the
// migrations by tests/helpers/global-setup.ts. The real dev.db is never touched.

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

const TEST_DATABASE_URL = `file:${path("./tests/.tmp/test.db")}`;

export default defineConfig({
  resolve: {
    alias: {
      "@tests": path("./tests"),
      "@": path("./src"),
      // "server-only" throws outside a Next.js server; tests swap in an empty module.
      "server-only": path("./tests/helpers/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/api/**/*.test.ts", "src/**/*.test.ts"],
    // .claude/ holds other sessions' working copies: never collect tests from it.
    exclude: ["node_modules/**", ".next/**", ".claude/**", "tests/e2e/**"],
    globalSetup: "./tests/helpers/global-setup.ts",
    // One SQLite file is shared, so test files run one after another.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: TEST_DATABASE_URL,
    },
  },
});
