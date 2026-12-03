// Shared by the scripts in this folder: start a locally installed
// command-line tool through its JavaScript entry file with the current Node.
//
// Going through Node directly (instead of the .cmd shims in
// node_modules/.bin) is what makes the same npm scripts work in PowerShell,
// cmd and macOS/Linux shells.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withDefaults } from "./env.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const ENTRY = {
  next: join("node_modules", "next", "dist", "bin", "next"),
  prisma: join("node_modules", "prisma", "build", "index.js"),
  tsx: join("node_modules", "tsx", "dist", "cli.mjs"),
};

/** Runs a tool and resolves with its exit code. Output goes to the terminal. */
export function run(tool, args = [], extraEnv = {}) {
  const entry = ENTRY[tool];
  if (!entry) {
    throw new Error(`Unknown tool "${tool}". Known tools: ${Object.keys(ENTRY).join(", ")}`);
  }
  const entryPath = join(root, entry);
  if (!existsSync(entryPath)) {
    console.error(`\n  "${tool}" is not installed yet. Run:  npm install\n`);
    process.exit(1);
  }
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [entryPath, ...args], {
      cwd: root,
      stdio: "inherit",
      env: { ...withDefaults(), ...extraEnv },
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}
