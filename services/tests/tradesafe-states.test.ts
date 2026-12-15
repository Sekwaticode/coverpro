/** TradeSafe state sets. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALLOCATION_STATES,
  CLOSED_STATES,
  FUNDED_STATES,
  HELD_ALLOCATION_STATES,
  holdsMoney,
  REFUND_STATES,
  RELEASED_ALLOCATION_STATES,
  TRANSACTION_STATES,
  UNPAID_STATES,
} from "../src/modules/tradesafe/tradesafe.states.js";

const escrow = (state: string, ...allocations: string[]) => ({
  state,
  allocations: allocations.map((allocation) => ({ state: allocation })),
});

test("cancelled counts as closed and refunded in both spellings", () => {
  for (const state of ["CANCELED", "CANCELLED", "ADMIN_CANCELED", "ADMIN_CANCELLED"]) {
    assert.ok(CLOSED_STATES.has(state), `${state} closed`);
    assert.ok(REFUND_STATES.has(state), `${state} refunded`);
    assert.equal(holdsMoney(escrow(state, "CREATED")), false, `${state} holds no money`);
  }
});

test("an allocation in renegotiation (pending amendment) still holds money", () => {
  assert.equal(holdsMoney(escrow("INITIATED", "RENEGOTIATION")), true);
});

test("cancelled and declined allocations hold no money", () => {
  assert.equal(holdsMoney(escrow("INITIATED", "CANCELED", "FUNDS_RELEASED")), false);
  assert.equal(holdsMoney(escrow("INITIATED", "DECLINED")), false);
});

test("every allocation state is held, released, or closed (none forgotten)", () => {
  const closed = new Set(["CANCELED", "DECLINED"]);
  for (const state of ALLOCATION_STATES) {
    const buckets = [
      HELD_ALLOCATION_STATES.has(state),
      RELEASED_ALLOCATION_STATES.has(state),
      closed.has(state),
    ].filter(Boolean).length;
    assert.equal(buckets, 1, `${state} is in exactly one bucket`);
  }
});

test("transaction sets only use real states or the docs' CANCELLED spelling", () => {
  const known = new Set<string>([...TRANSACTION_STATES, "CANCELLED", "ADMIN_CANCELLED"]);
  for (const set of [UNPAID_STATES, FUNDED_STATES, CLOSED_STATES, REFUND_STATES]) {
    for (const state of set) assert.ok(known.has(state), `${state} is a TradeSafe state`);
  }
});

test("unpaid, funded and closed don't overlap", () => {
  for (const state of UNPAID_STATES) {
    assert.ok(!FUNDED_STATES.has(state) && !CLOSED_STATES.has(state), state);
  }
  for (const state of FUNDED_STATES) assert.ok(!CLOSED_STATES.has(state), state);
});
