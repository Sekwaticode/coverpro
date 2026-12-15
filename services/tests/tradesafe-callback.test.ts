/** TradeSafe callback parsing. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  callbackBodyKeys,
  callbackTransactionId,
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
