/** TradeSafe callback parsing. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  callbackBodyKeys,
  callbackClientIp,
  callbackTransactionId,
  isTradeSafeCallbackIp,
} from "../src/modules/tradesafe/tradesafe.callback.js";

// The example payload from TradeSafe's callback docs (docs.tradesafe.co.za, Nov 2026).
const documented = {
  url: "https://api.example.com/api/tradesafe/callback?token=secret",
  data: {
    id: "4tFgPYJ0HNxUNTuSm2ZXIh",
    reference: "TKYB6PZ3",
    state: "FUNDS_RECEIVED",
    balance: "0.0000",
    updated_at: "2026-11-16T10:00:00.000000Z",
    allocations: [
      { id: "1qQ6bN4YbVZ8GtmWQXdbP9", state: "CREATED", updated_at: "2026-11-16T10:00:00.000000Z" },
    ],
  },
};

test("reads the transaction id from the documented callback body (data.id)", () => {
  assert.equal(callbackTransactionId(documented), "4tFgPYJ0HNxUNTuSm2ZXIh");
});

test("data.id wins over a top-level id", () => {
  assert.equal(callbackTransactionId({ id: "top", data: { id: "nested" } }), "nested");
});

test("falls back to a top-level id or transactionId", () => {
  assert.equal(callbackTransactionId({ id: "abc" }), "abc");
  assert.equal(callbackTransactionId({ transactionId: "def" }), "def");
  assert.equal(callbackTransactionId({ data: { reference: "X" }, id: "ghi" }), "ghi");
});

test("no usable id gives undefined, so the callback is rejected", () => {
  assert.equal(callbackTransactionId(undefined), undefined);
  assert.equal(callbackTransactionId("id"), undefined);
  assert.equal(callbackTransactionId({}), undefined);
  assert.equal(callbackTransactionId({ data: { id: "" } }), undefined);
  assert.equal(callbackTransactionId({ data: { id: 42 } }), undefined);
  assert.equal(callbackTransactionId({ data: [{ id: "x" }] }), undefined);
});

test("logs body keys without values", () => {
  assert.equal(
    callbackBodyKeys({ url: "u", data: { reference: "R", state: "S" } }),
    "url,data,data.reference,data.state",
  );
  assert.equal(callbackBodyKeys(null), "");
});

// --- IP allow-list -----------------------------------------------------------

const fromPeer = (remoteAddress: string, ip: string, cfConnectingIp?: string) => ({
  ip,
  socket: { remoteAddress },
  headers: cfConnectingIp ? { "cf-connecting-ip": cfConnectingIp } : {},
});

test("behind the tunnel, CF-Connecting-IP is used when cloudflared (loopback) connects", () => {
  assert.equal(callbackClientIp(fromPeer("127.0.0.1", "13.244.48.16", "13.244.48.16"), true), "13.244.48.16");
  assert.equal(callbackClientIp(fromPeer("::ffff:127.0.0.1", "x", "13.244.147.116"), true), "13.244.147.116");
  assert.equal(callbackClientIp(fromPeer("::1", "x", "13.244.147.116"), true), "13.244.147.116");
});

test("CF-Connecting-IP from anyone but the local cloudflared is ignored (spoofing)", () => {
  assert.equal(callbackClientIp(fromPeer("203.0.113.9", "203.0.113.9", "13.244.48.16"), true), "203.0.113.9");
});

test("without the tunnel flag, request.ip (TRUST_PROXY_HOPS) decides", () => {
  assert.equal(callbackClientIp(fromPeer("127.0.0.1", "198.51.100.4", "13.244.48.16"), false), "198.51.100.4");
  assert.equal(callbackClientIp(fromPeer("10.0.0.2", "::ffff:13.244.48.16"), false), "13.244.48.16");
});

test("only TradeSafe's IPs for the configured environment are allowed", () => {
  assert.equal(isTradeSafeCallbackIp("13.244.48.16", "sandbox"), true);
  assert.equal(isTradeSafeCallbackIp("13.244.147.116", "sandbox"), true);
  assert.equal(isTradeSafeCallbackIp("13.244.170.245", "production"), true);
  assert.equal(isTradeSafeCallbackIp("13.244.43.204", "production"), true);
  // Sandbox IPs can't call production, and vice versa.
  assert.equal(isTradeSafeCallbackIp("13.244.48.16", "production"), false);
  assert.equal(isTradeSafeCallbackIp("13.244.170.245", "sandbox"), false);
  assert.equal(isTradeSafeCallbackIp("197.184.161.115", "sandbox"), false);
  assert.equal(isTradeSafeCallbackIp(undefined, "sandbox"), false);
});
