import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The port is derived from the folder path (same rule as scripts/port.mjs),
// so two working copies on one machine never collide.
function portFor(root: string, base: number): number {
  let hash = 0;
  for (const char of root) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return base + (hash % 400);
}

// Browser tests.  Run with:  npm run test:e2e
// (first time on a new machine:  npx playwright install chromium)
//
// They build the app and run it on its own port against its own database
// (tests/.tmp/e2e.db), so they never touch dev.db or a running `npm run dev`.

// Playwright loads this file as CommonJS, so __dirname is available.
const root = __dirname;
const port = Number(process.env.E2E_PORT ?? portFor(root, 3800));
const databaseUrl = `file:${join(root, "tests", ".tmp", "e2e.db")}`;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/helpers/e2e-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  outputDir: "./test-results",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node scripts/run.mjs next build && node scripts/run.mjs next start -H 127.0.0.1 -p ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { DATABASE_URL: databaseUrl, AUTH_RATE_LIMIT: "1000" },
  },
});
