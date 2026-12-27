/**
 * The real API over HTTP: sign-in rules, headers, CORS, webhooks and errors. Needs no
 * database, Redis or accounts, because every request here is refused before those are used.
 */
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import type { Router } from "express";

// Set before anything is imported, so nothing from .env (a real database, real keys) is used.
const { publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
Object.assign(process.env, {
  NODE_ENV: "development",
  DATABASE_URL: "postgres://test:test@127.0.0.1:1/test",
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "1",
  NATS_URL: "nats://127.0.0.1:1",
  CLERK_SECRET_KEY: "sk_test_not_a_real_key",
  CLERK_JWT_KEY: publicKey,
  ONE_MINUTE_LOGS_API_KEY: "test",
  ADMIN_SESSION_SECRET: "test-admin-secret",
  TRADESAFE_CLIENT_ID: "test",
  TRADESAFE_CLIENT_SECRET: "test",
  TRADESAFE_CALLBACK_SECRET: "test-callback-secret",
  TRADESAFE_CALLBACK_IP_ALLOWLIST: "false",
  VERIFYNOW_WEBHOOK_SECRET: "test-webhook-secret",
  DAILY_WEBHOOK_SECRET: Buffer.from("test-daily-secret").toString("base64"),
  LANDING_PAGE: "https://site.example",
  CORS_ORIGINS: "",
  TRUST_PROXY_HOPS: "0",
});

let server: Server;
let base: string;
const realFetch = globalThis.fetch;
const realError = console.error;

before(async () => {
  // Nothing in this test may reach the internet (logs, TradeSafe, Clerk).
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  };
  console.error = () => {};
  const { app } = await import("../src/app.js");
  server = createServer(app).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  server.closeAllConnections();
  server.close();
  // The database and log clients keep timers running.
  setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref();
});

const api = (path: string, init?: RequestInit) => fetch(`${base}/api/v1${path}`, init);

/** Everything that works without signing in. A new public route must be added here on purpose. */
const PUBLIC = new Set([
  "GET /agency/search",
  "GET /agency/profile/:id",
  "GET /freelancer/search",
  "GET /freelancer/profile/:id",
  "GET /listings/public",
  "GET /listings/public/:id",
  "POST /admin/auth/login",
  // These check a secret or signature instead; see the webhook test.
  "POST /tradesafe/callback",
  "POST /identity/webhook",
  "POST /meetings/webhook",
]);

const routesOf = async (): Promise<string[]> => {
  const load = async (path: string, name: string) =>
    ((await import(`../src/modules/${path}.route.js`)) as Record<string, Router>)[name]!;
  const routers: [string, Router][] = [
    ["/auth", await load("auth/auth", "authRouter")],
    ["/client", await load("client/client", "clientRouter")],
    ["/freelancer", await load("freelancer/freelancer", "freelancerRouter")],
    ["/listings", await load("listings/listings", "listingRouter")],
    ["/bookings", await load("bookings/bookings", "bookingRouter")],
    ["/account", await load("account/account", "accountRouter")],
    ["/dashboard", await load("dashboard/dashboard", "dashboardRouter")],
    ["/notifications", await load("notifications/notifications", "notificationRouter")],
    ["/conversations", await load("messaging/messaging", "messagingRouter")],
    ["/contracts", await load("contracts/contracts", "contractsRouter")],
    ["/identity", await load("identity/identity", "identityRouter")],
    ["/agency", await load("agency/agency", "agencyRouter")],
    ["/meetings", await load("meetings/meetings", "meetingsRouter")],
    ["/tradesafe", await load("tradesafe/tradesafe", "tradesafeRouter")],
    ["/admin", await load("admin/admin", "adminRouter")],
    ["/admin/moderation", await load("admin/moderation", "moderationRouter")],
  ];
  const listed = routers.flatMap(([prefix, router]) =>
    router.stack.flatMap(({ route }) =>
      route
        ? [...new Set(route.stack.map((layer) => layer.method.toUpperCase()))].map(
            (method) => `${method} ${prefix}${route.path === "/" ? "" : route.path}`,
          )
        : [],
    ),
  );
  // Built by a function, so they can't be read from a router.
  const workspace = ["GET board", "POST tasks", "PATCH tasks/:id", "GET calendar", "GET analytics", "GET people"];
  return [
    ...listed,
    ...["/workspace", "/admin/workspace"].flatMap((prefix) =>
      workspace.map((entry) => entry.replace(" ", ` ${prefix}/`)),
    ),
  ];
};

const callAll = async (headers: Record<string, string>) => {
  const routes = (await routesOf()).filter((route) => !PUBLIC.has(route));
  assert.ok(routes.length > 80, `Only ${routes.length} routes were found.`);
  const open: string[] = [];
  for (const route of routes) {
    const [method, path] = route.split(" ") as [string, string];
    const response = await api(
      `${path.replace(/:\w+/g, "3f0c9a3e-8a55-4a53-9f0e-0d6f3b1b7c11")}?role=client`,
      {
        method,
        headers: method === "GET" ? headers : { ...headers, "Content-Type": "application/json" },
        body: method === "GET" ? undefined : '{"role":"client"}',
      },
    );
    await response.body?.cancel();
    if (response.status !== 401) open.push(`${route} -> ${response.status}`);
  }
  assert.equal(open.join("\n"), "");
};

test("every route that isn't on the public list refuses a visitor", () => callAll({}));

test("every such route refuses a made-up token", () =>
  callAll({ Authorization: "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ1c2VyXzEifQ.x" }));

test("webhooks refuse calls without the right secret or signature", async () => {
  const json = { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"id":"x"}' };
  assert.equal((await api("/tradesafe/callback", json)).status, 401);
  assert.equal((await api("/tradesafe/callback?token=wrong", json)).status, 401);
  assert.equal((await api("/identity/webhook", json)).status, 401);
  assert.equal((await api("/meetings/webhook", json)).status, 400);
  // The right secret gets past the check, to the missing transaction id.
  const allowed = await api("/tradesafe/callback?token=test-callback-secret", { ...json, body: "{}" });
  assert.equal(allowed.status, 400);
});

test("only CoverPro's own sites may call the API from a browser", async () => {
  const allow = async (origin: string) =>
    (await api("/health", { headers: { Origin: origin } })).headers.get("access-control-allow-origin");
  assert.equal(await allow("https://site.example"), "https://site.example");
  assert.equal(await allow("https://evil.example"), null);
  assert.equal(await allow("https://site.example.evil.example"), null);
});

test("responses carry the security headers", async () => {
  const { headers } = await api("/health");
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.match(headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.equal(headers.get("x-powered-by"), null);
});

test("errors are JSON and give nothing internal away", async () => {
  const missing = await api("/nope");
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { success: false, message: "Route not found." });

  const post = (body: string) =>
    api("/admin/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  const invalid = await post("{not json");
  assert.equal(invalid.status, 400);
  assert.doesNotMatch(await invalid.text(), /SyntaxError|node_modules|at /);
  assert.equal((await post(JSON.stringify({ email: "x".repeat(1_100_000) }))).status, 413);

  // The database is unreachable here, so this one fails inside.
  const failed = await api("/listings/public");
  assert.equal(failed.status, 500);
  assert.equal(((await failed.json()) as { message: string }).message, "Something went wrong. Please try again.");
});

test("sign-in fails closed when attempts can't be counted", async () => {
  const response = await api("/admin/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "a@b.example", password: "x" }),
  });
  assert.equal(response.status, 503);
});

test("readiness reports an outage, while the deploy check still says the process is up", async () => {
  assert.equal((await api("/health")).status, 200);
  const ready = await api("/health/ready");
  assert.equal(ready.status, 503);
  assert.deepEqual(((await ready.json()) as { data: unknown }).data, {
    database: false,
    redis: false,
    nats: false,
  });
});
