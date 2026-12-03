// Make a zip of the project to send to someone:  npm run package
//
// It writes gudfood.zip in the project folder. The zip holds the source code
// only: no node_modules, no database, no build output. The other person
// unzips it and runs the three commands in the README.
//
// The zip is made by git from the last commit, so it contains exactly what
// is committed. Files that are ignored by git, and the folders marked
// "export-ignore" in .gitattributes, are left out.

import { spawnSync } from "node:child_process";
import { existsSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { root } from "./lib.mjs";

const OUTPUT = "gudfood.zip";

function fail(message) {
  console.error(`\n  Packaging stopped: ${message}\n`);
  process.exit(1);
}

/** Runs git in the project folder and returns its result. */
function git(args) {
  return spawnSync("git", args, { cwd: root, encoding: "utf8" });
}

const version = git(["--version"]);
if (version.error || version.status !== 0) {
  fail("git was not found. Install it from https://git-scm.com and try again.");
}
if (git(["rev-parse", "--is-inside-work-tree"]).status !== 0) {
  fail("this folder is not a git repository, so there is no commit to package.");
}

const changes = git(["status", "--porcelain"]).stdout.trim();
if (changes) {
  console.log("\n  Note: some files have changes that are not committed yet.");
  console.log("  The zip holds the last commit, so those changes are NOT in it.");
}

const outputPath = join(root, OUTPUT);
if (existsSync(outputPath)) rmSync(outputPath);

// --prefix puts everything in a "gudfood" folder inside the zip.
const archive = git(["archive", "--format=zip", "--prefix=gudfood/", "-o", OUTPUT, "HEAD"]);
if (archive.status !== 0) {
  fail(`git could not make the zip.\n${archive.stderr}`);
}

const megabytes = (statSync(outputPath).size / (1024 * 1024)).toFixed(1);
console.log(`\n  Made ${OUTPUT} (${megabytes} MB).`);
console.log("  Send it to the other person. They unzip it, open the gudfood folder in a terminal and run:\n");
console.log("    npm install");
console.log("    npm run setup");
console.log("    npm run dev\n");
