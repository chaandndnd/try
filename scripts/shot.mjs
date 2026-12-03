// Screenshots of signed-in pages, for checking UI work by eye.
//
//   npm run shot -- /dashboard /inventory /inventory/new
//
// It starts its own dev server on a spare port, logs in (demo account by
// default), saves a desktop and a phone screenshot of every path to
// test-results/shots/, prints any browser console errors, and stops the
// server again. Options:
//   --email=you@example.com --password=secret   log in as someone else
//   --public                                     do not log in (landing, login pages)
//   --full                                       capture the whole page, not just the first screen

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";
import { withDefaults } from "./env.mjs";
import { root } from "./lib.mjs";
import { portFor } from "./port.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? fallback;
const flag = (name) => args.includes(`--${name}`);
const paths = args.filter((arg) => arg.startsWith("/"));

if (paths.length === 0) {
  console.error("Give at least one path, for example:  npm run shot -- /dashboard /inventory");
  process.exit(1);
}

const port = Number(option("port", portFor(root, 3300)));
const base = `http://127.0.0.1:${port}`;
const outDir = join(root, "test-results", "shots");
mkdirSync(outDir, { recursive: true });

const server = spawn(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: root,
  env: withDefaults(),
  stdio: "ignore",
});

async function waitForServer() {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const response = await fetch(`${base}/login`);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`The dev server did not start on port ${port}. Is another "next dev" running in this folder?`);
}

let exitCode = 0;
const browser = await chromium.launch();
try {
  await waitForServer();
  const views = [
    { name: "desktop", options: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", options: { ...devices["iPhone 15"] } },
  ];
  for (const view of views) {
    const context = await browser.newContext(view.options);
    const page = await context.newPage();
    const problems = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(String(error)));

    if (!flag("public")) {
      await page.goto(`${base}/login`);
      await page.getByLabel("Email").fill(option("email", "demo@gudfood.app"));
      await page.getByLabel("Password", { exact: true }).fill(option("password", "gudfood-demo"));
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL("**/dashboard");
    }
    for (const path of paths) {
      await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(600);
      const name = `${path.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-") || "home"}-${view.name}.png`;
      await page.screenshot({ path: join(outDir, name), fullPage: flag("full") });
      console.log(`saved test-results/shots/${name}`);
    }
    if (problems.length > 0) {
      console.log(`console errors (${view.name}):\n  ${[...new Set(problems)].join("\n  ")}`);
    }
    await context.close();
  }
} catch (error) {
  console.error(String(error));
  exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
process.exit(exitCode);
