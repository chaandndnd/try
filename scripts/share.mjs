// Share the app with other devices on the same Wi-Fi:  npm run share
//
//   1. builds the production version of the app
//   2. starts it so that other devices on this network can reach it
//   3. prints the link to give them
//
// It only works while this computer is on and the other person is on the
// SAME network (the same Wi-Fi or hotspot). It is not a public internet link.
// The link is plain http, so use it on a network you trust (home, a phone
// hotspot), not on public Wi-Fi. Everyone still has to log in.
//
//   npm run share -- --port=4000    use another port
//   npm run share -- --no-build     skip the build (after a recent one)

import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { root, run } from "./lib.mjs";

const args = process.argv.slice(2);
const portArg = args.find((arg) => arg.startsWith("--port="));
const port = Number(portArg ? portArg.split("=")[1] : 3000);
const skipBuild = args.includes("--no-build");

function fail(message) {
  console.error(`\n  Sharing stopped: ${message}\n`);
  process.exit(1);
}

if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  fail("the port must be a whole number between 1024 and 65535.");
}
if (!existsSync(join(root, "prisma", "dev.db"))) {
  fail("the database does not exist yet. Run:  npm run setup");
}

/** True if nothing is listening on the port at this address yet. */
function addressIsFree(portNumber, host) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(portNumber, host);
  });
}

/**
 * True if the port is free. Both addresses are tried: "npm run dev" listens
 * on 127.0.0.1 only, and a probe of 0.0.0.0 alone does not notice it.
 */
async function portIsFree(portNumber) {
  return (await addressIsFree(portNumber, "127.0.0.1")) && (await addressIsFree(portNumber, "0.0.0.0"));
}

/** True for the address ranges home and office networks use (10.x, 172.16-31.x, 192.168.x). */
function isHomeNetworkAddress(address) {
  const [a, b] = address.split(".").map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/**
 * This computer's addresses on the local network. VPN and other special
 * addresses are left out: a friend on the Wi-Fi could not use them.
 */
function networkAddresses() {
  const found = [];
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal && isHomeNetworkAddress(address.address)) {
        found.push(address.address);
      }
    }
  }
  return found;
}

if (!(await portIsFree(port))) {
  fail(
    `port ${port} is already in use. Stop the other copy of the app (Ctrl+C in its window) or run:  npm run share -- --port=${port + 1}`,
  );
}

if (!skipBuild) {
  console.log("\n> Building the app (this takes a minute)");
  const code = await run("next", ["build"]);
  if (code !== 0) fail("the build failed (see the messages above).");
}

const addresses = networkAddresses();
console.log("\n  gudfood. is being shared on this network.\n");
console.log(`  On this computer:   http://localhost:${port}`);
if (addresses.length === 0) {
  console.log("  No network connection was found, so other devices cannot reach it yet.");
} else {
  for (const address of addresses) {
    console.log(`  On other devices:   http://${address}:${port}`);
  }
}
console.log("\n  The other device must be on the same Wi-Fi. Keep this window open.");
console.log("  If the link does not open, allow Node.js through the firewall when asked.");
console.log("  Press Ctrl+C to stop sharing.\n");

process.exit(await run("next", ["start", "-H", "0.0.0.0", "-p", String(port)]));
