import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// Runs once before the browser tests: a fresh database with the migrations
// applied and the seed (recipes, achievements, demo account) loaded.

// Playwright loads this file as CommonJS, so __dirname is available.
const root = join(__dirname, "..", "..");
const tmp = join(root, "tests", ".tmp");

export default function setup() {
  mkdirSync(tmp, { recursive: true });
  for (const file of ["e2e.db", "e2e.db-journal"]) rmSync(join(tmp, file), { force: true });
  const env = { ...process.env, DATABASE_URL: `file:${join(tmp, "e2e.db")}`, PRISMA_HIDE_UPDATE_MESSAGE: "1" };
  const node = (args: string[]) => execFileSync(process.execPath, args, { cwd: root, env, stdio: "pipe" });
  node([join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"]);
  node([join(root, "node_modules/tsx/dist/cli.mjs"), "--conditions=react-server", "prisma/seed.ts"]);
}
