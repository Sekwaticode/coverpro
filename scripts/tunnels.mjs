/**
 * Shares the local CoverPro apps on sekwaticode.co.za over one Cloudflare tunnel.
 *
 *   node scripts/tunnels.mjs                build the apps, then start everything
 *   node scripts/tunnels.mjs --skip-build   start the builds from last time
 *
 * The apps run as production builds, which need far less memory than dev servers. The API
 * stays in development mode, so TradeSafe and VerifyNow stay in their sandboxes.
 * Stop your own dev servers first. No .env file is changed: the addresses are only passed
 * to the builds and servers started here.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TUNNEL = "coverpro";
const DOMAIN = "sekwaticode.co.za";
const TUNNEL_CONFIG = path.join(ROOT, "scripts/cloudflared.yml");
const NEXT = "node_modules/next/dist/bin/next";
const TUNNEL_TIMEOUT_MS = 60_000;
const READY_TIMEOUT_MS = 300_000;
const skipBuild = process.argv.includes("--skip-build");

const unknown = process.argv.slice(2).find((argument) => argument !== "--skip-build");
if (unknown) {
  console.error(`Unknown option ${unknown}. The only option is --skip-build.`);
  process.exit(1);
}

// The addresses and ports must match scripts/cloudflared.yml.
const services = [
  { name: "api", port: 4000, dir: "services", host: `api.${DOMAIN}` },
  { name: "landing", port: 3000, dir: "apps/landing-page", host: DOMAIN },
  { name: "freelancer", port: 3001, dir: "apps/freelancer-dashboard", host: `pro.${DOMAIN}` },
  { name: "client", port: 3002, dir: "apps/client-dashboard", host: `client.${DOMAIN}` },
  { name: "agency", port: 3003, dir: "apps/agency-dashboard", host: `agency.${DOMAIN}` },
  { name: "admin", port: 3004, dir: "apps/admin-dashboard", host: `admin.${DOMAIN}` },
];
const apps = services.filter(({ name }) => name !== "api");
const url = Object.fromEntries(services.map(({ name, host }) => [name, `https://${host}`]));

const appEnv = {
  NEXT_PUBLIC_LANDING_PAGE: url.landing,
  NEXT_PUBLIC_FREELANCER_DASHBOARD: url.freelancer,
  NEXT_PUBLIC_CLIENT_DASHBOARD: url.client,
  NEXT_PUBLIC_AGENCY_DASHBOARD: url.agency,
  NEXT_PUBLIC_SERVER_URI: `${url.api}/api/v1`,
};
const apiEnv = {
  PORT: "4000",
  LANDING_PAGE: url.landing,
  FREELANCER_DASHBOARD: url.freelancer,
  CLIENT_DASHBOARD: url.client,
  AGENCY_DASHBOARD: url.agency,
  CORS_ORIGINS: url.admin,
  PUBLIC_API_URL: url.api,
  // cloudflared sits in front, so rate limits see each visitor rather than one address.
  TRUST_PROXY_HOPS: "1",
  // Lets the TradeSafe callback IP allow-list trust CF-Connecting-IP from cloudflared.
  CLOUDFLARE_TUNNEL: "true",
};
// The public admin dashboard shouldn't depend on a short secret meant for this computer.
const adminSecret = { ADMIN_SESSION_SECRET: randomBytes(32).toString("hex") };

const children = new Set();
let stopping = false;

const stop = (code) => {
  if (stopping) return;
  stopping = true;
  console.log("\nStopping the tunnel and servers...");
  for (const child of children) {
    if (process.platform === "win32") {
      // Next and tsx start processes of their own, which kill() would leave running.
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
  process.exit(code);
};
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("SIGHUP", () => stop(0));

const fail = (message) => {
  console.error(`\n${message}`);
  stop(1);
};

const start = (command, args, options) => {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], ...options });
  children.add(child);
  child.on("exit", () => children.delete(child));
  return child;
};

const eachLine = (child, onLine) => {
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on("line", onLine);
  }
};

const inUse = (port, host) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(1_000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });

// Next listens on IPv6, so both are checked.
const answers = async (port) => (await inUse(port, "127.0.0.1")) || (await inUse(port, "::1"));

/** Resolves once Cloudflare has connected the tunnel. */
const openTunnel = () =>
  new Promise((resolve, reject) => {
    const child = start("cloudflared", [
      "tunnel",
      "--no-autoupdate",
      "--config",
      TUNNEL_CONFIG,
      "run",
      TUNNEL,
    ]);
    const recent = [];
    let ready = false;
    const giveUp = (why) => {
      clearTimeout(timer);
      reject(new Error(`The tunnel didn't start: ${why}\n${recent.join("\n")}`));
    };
    const timer = setTimeout(() => giveUp("it took too long."), TUNNEL_TIMEOUT_MS);

    child.on("error", (error) =>
      giveUp(
        error.code === "ENOENT"
          ? "cloudflared isn't installed or isn't on the PATH."
          : error.message,
      ),
    );
    child.on("exit", (code) => {
      if (stopping) return;
      if (ready) fail(`The tunnel closed (exit code ${code}). Run this again.`);
      else giveUp(`cloudflared stopped (exit code ${code}).`);
    });
    eachLine(child, (line) => {
      recent.push(line);
      if (recent.length > 8) recent.shift();
      if (!ready && line.includes("Registered tunnel connection")) {
        ready = true;
        clearTimeout(timer);
        resolve();
      }
    });
  });

const build = ({ name, dir }) =>
  new Promise((resolve, reject) => {
    console.log(`Building ${name}...`);
    const child = start(process.execPath, [NEXT, "build"], {
      cwd: path.join(ROOT, dir),
      env: { ...process.env, ...appEnv },
    });
    const output = [];
    eachLine(child, (line) => output.push(line));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else if (!stopping) {
        reject(new Error(`The ${name} build failed:\n${output.slice(-40).join("\n")}`));
      }
    });
  });

const startServer = ({ name, port, dir }, env) => {
  const cwd = path.join(ROOT, dir);
  const args =
    name === "api"
      ? ["node_modules/tsx/dist/cli.mjs", "src/server.ts"]
      : [NEXT, "start", "-p", String(port)];
  const child = start(process.execPath, args, { cwd, env: { ...process.env, ...env } });
  eachLine(child, (line) => {
    if (line.trim()) console.log(`[${name}] ${line}`);
  });
  child.on("error", (error) => console.error(`[${name}] ${error.message}`));
  child.on("exit", (code) => {
    if (!stopping) fail(`The ${name} server stopped (exit code ${code}). See its messages above.`);
  });
};

/** Waits until something answers on the port. */
const waitForPort = async ({ name, port }) => {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await answers(port)) return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`The ${name} server didn't start in time. See its messages above.`);
};

const checkBeforeStarting = async () => {
  const problems = [];
  for (const { name, port, dir } of services) {
    if (!existsSync(path.join(ROOT, dir, "node_modules"))) {
      problems.push(`${dir} has no node_modules: run npm install there.`);
    }
    if (await answers(port)) {
      problems.push(`Port ${port} (${name}) is in use: stop that server first.`);
    }
  }
  const apiEnvFile = path.join(ROOT, "services/.env");
  const apiPort =
    existsSync(apiEnvFile) && readFileSync(apiEnvFile, "utf8").match(/^PORT\s*=\s*"?(\d+)/m)?.[1];
  if (apiPort && apiPort !== "4000") problems.push(`services/.env has PORT=${apiPort}; this expects 4000.`);
  if (!existsSync(path.join(os.homedir(), ".cloudflared/cert.pem"))) {
    problems.push("cloudflared isn't logged in: run cloudflared tunnel login.");
  }
  for (const { name, dir } of skipBuild ? apps : []) {
    if (!existsSync(path.join(ROOT, dir, ".next/BUILD_ID"))) {
      problems.push(`${name} hasn't been built: run this without --skip-build.`);
    }
  }
  for (const [name, port] of [["Redis", 6379], ["NATS", 4222]]) {
    if (!(await answers(port))) problems.push(`${name} isn't running on port ${port}: open Docker Desktop.`);
  }
  return problems;
};

const main = async () => {
  const problems = await checkBeforeStarting();
  if (problems.length > 0) return fail(problems.map((problem) => `- ${problem}`).join("\n"));

  // One at a time, before any server starts: several builds at once can exhaust the memory.
  if (!skipBuild) for (const app of apps) await build(app);

  // One at a time too, API first: together they starve each other of CPU while starting.
  for (const service of services) {
    console.log(`Starting ${service.name}...`);
    if (service.name === "api") startServer(service, { ...apiEnv, ...adminSecret });
    else if (service.name === "admin") startServer(service, { ...appEnv, ...adminSecret });
    else startServer(service, appEnv);
    await waitForPort(service);
  }

  console.log("Opening the tunnel...");
  await openTunnel();

  console.log(
    [
      "",
      "=".repeat(70),
      `Open and share:  ${url.landing}`,
      ...services
        .filter(({ name }) => name !== "landing")
        .map(({ name }) => `  ${name.padEnd(14)} ${url[name]}`),
      "",
      "Anyone with these links can use your current database. Ctrl+C stops everything.",
      "=".repeat(70),
      "",
    ].join("\n"),
  );
};

main().catch((error) => fail(error.message));
