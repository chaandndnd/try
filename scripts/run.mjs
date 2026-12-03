// Runs a locally installed command-line tool with the default environment.
//
//   node scripts/run.mjs next dev
//   node scripts/run.mjs prisma migrate deploy
//
// npm scripts call this so that no .env file and no shell-specific syntax is
// needed (see scripts/lib.mjs and scripts/env.mjs).

import { run } from "./lib.mjs";

const [tool, ...args] = process.argv.slice(2);
if (!tool) {
  console.error("Usage: node scripts/run.mjs <next|prisma|tsx> [arguments]");
  process.exit(1);
}
process.exit(await run(tool, args));
