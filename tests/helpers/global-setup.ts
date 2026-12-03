import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Runs once before all tests: builds a fresh, empty test database from the
// real migrations.

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = join(root, "tests", ".tmp");
const databaseUrl = `file:${join(tmp, "test.db")}`;

export default function setup() {
  mkdirSync(tmp, { recursive: true });
  for (const file of ["test.db", "test.db-journal"]) {
    rmSync(join(tmp, file), { force: true });
  }
  execFileSync(process.execPath, [join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: databaseUrl, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    stdio: "pipe",
  });
}
