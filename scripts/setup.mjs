// One-command setup:  npm run setup
//
//   1. checks the Node.js version
//   2. generates the Prisma client
//   3. creates / updates the SQLite database from the migrations
//   4. loads the recipes, achievements and the demo account
//
// npm run db:reset  does the same after deleting the database file first.

import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { root, run } from "./lib.mjs";

const reset = process.argv.includes("--reset");

function fail(message) {
  console.error(`\n  Setup stopped: ${message}\n`);
  process.exit(1);
}

async function step(label, tool, args) {
  console.log(`\n> ${label}`);
  const code = await run(tool, args);
  if (code !== 0) fail(`"${label}" failed (see the messages above).`);
}

// 1. Node version: Next.js 16 needs 20.9 or newer.
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  fail(
    `Node.js ${process.versions.node} is too old. Install the current LTS from https://nodejs.org and try again.`,
  );
}
if (!existsSync(join(root, "node_modules"))) {
  fail("Packages are not installed yet. Run:  npm install");
}

if (reset) {
  // Only the default database file is ever deleted here.
  for (const file of ["dev.db", "dev.db-journal"]) {
    const path = join(root, "prisma", file);
    if (existsSync(path)) rmSync(path);
  }
  console.log("> Deleted the local database (prisma/dev.db)");
}

await step("Generating the database client", "prisma", ["generate"]);
await step("Creating the database", "prisma", ["migrate", "deploy"]);
await step("Loading recipes, achievements and demo data", "tsx", ["--conditions=react-server", "prisma/seed.ts"]);

console.log("\n  gudfood. is ready. Start it with:  npm run dev\n");
