/** Amounts just below and at the limits that TradeSafe and CoverPro set. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseListing } from "../src/modules/listings/listings.validation.js";
import { holdsMoney } from "../src/modules/tradesafe/tradesafe.api.js";

const service = (...amounts: number[]) => ({
  title: "Bathroom retiling",
  description: "Remove the old tiles, prepare the walls and retile the bathroom.",
  category: "Tiling",
  milestones: amounts.map((amount, index) => ({ title: `Step ${index + 1}`, amount, days: 2 })),
});

test("a service must cost at least R50 in total", () => {
  assert.throws(() => parseListing(service(49.99)), /at least R50/);
  assert.throws(() => parseListing(service(20, 29)), /at least R50/);
  assert.equal(parseListing(service(50)).milestones.length, 1);
  assert.equal(parseListing(service(25, 25)).milestones.length, 2);
});

test("a service can cost at most R1,000,000", () => {
  assert.throws(() => parseListing(service(1_000_000.01)), /at most R1,000,000/);
  assert.doesNotThrow(() => parseListing(service(1_000_000)));
});

test("a milestone needs a real amount", () => {
  assert.throws(() => parseListing(service(100, 0)), /Milestone 2: amount/);
  assert.throws(() => parseListing(service(100, Number.NaN)), /Milestone 2: amount/);
});

const escrow = (state: string, ...allocations: string[]) => ({
  state,
  allocations: allocations.map((allocation, index) => ({
    id: String(index),
    state: allocation,
    value: 50,
  })),
});

test("a contract's money counts as held until it is paid out or refunded", () => {
  assert.equal(holdsMoney(escrow("INITIATED", "FUNDS_RELEASED", "CREATED")), true);
  assert.equal(holdsMoney(escrow("PAYMENT_ERROR", "FUNDS_RELEASED", "CREATED")), true);
  assert.equal(holdsMoney(escrow("DISPUTED", "DISPUTED")), true);
  assert.equal(holdsMoney(escrow("REFUNDED", "CREATED")), false);
  assert.equal(holdsMoney(escrow("FUNDS_RELEASED", "FUNDS_RELEASED")), false);
});
