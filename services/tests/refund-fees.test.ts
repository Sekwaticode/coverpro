import assert from "node:assert/strict";
import test from "node:test";
import {
  agentFeePercent,
  FLAT_REFUND_FEE,
  recoveryFor,
  refundFeeOf,
} from "../src/modules/contracts/refund-fee-rules.js";

const paidBy = (method: string, processingFeeTotal: number | null, processed = true) => ({
  deposits: [{ method, processed }],
  calculation: { processingFeeTotal },
});

test("a refund costs the card fee for cards and a flat fee otherwise", () => {
  assert.equal(refundFeeOf(paidBy("ECEN", 299)), 299);
  assert.equal(refundFeeOf(paidBy("EFT", 97.75)), FLAT_REFUND_FEE);
  assert.equal(refundFeeOf(paidBy("WALLET", 57.5)), FLAT_REFUND_FEE);
  // Not seen yet: never guess a higher amount.
  assert.equal(refundFeeOf(paidBy("SNAP", 299)), FLAT_REFUND_FEE);
  assert.equal(refundFeeOf(paidBy("ECEN", null)), FLAT_REFUND_FEE);
});

test("an unpaid escrow costs nothing to cancel", () => {
  assert.equal(refundFeeOf(paidBy("ECEN", 299, false)), 0);
  assert.equal(refundFeeOf({ deposits: [], calculation: null }), 0);
});

test("a booking repays the whole fee when it can, and at most 20% of its price", () => {
  assert.equal(recoveryFor(10_000, 299), 299);
  assert.equal(recoveryFor(500, 299), 100);
  assert.equal(recoveryFor(10_000, 0), 0);
  // A leftover from rounding isn't chased.
  assert.equal(recoveryFor(10_000, 0.99), 0);
});

test("a recovery is never more than owed, and matches the percentage TradeSafe applies", () => {
  for (const price of [50, 99.99, 1000, 1234.56, 14_000, 1_000_000]) {
    for (const owed of [1, 8.63, 299, 4321.09]) {
      const recovery = recoveryFor(price, owed);
      assert.ok(recovery <= owed && recovery <= price * 0.2, `${recovery} of ${owed} on ${price}`);
      const taken = (price * agentFeePercent(0.1, price, recovery)) / 100 - price * 0.1;
      assert.ok(Math.abs(taken - recovery) < 0.011, `${taken} taken, ${recovery} recorded`);
    }
  }
});

test("CoverPro's share stays at the normal rate without a recovery", () => {
  assert.equal(agentFeePercent(0.1, 10_000, 0), 10);
  assert.equal(agentFeePercent(0.1, 10_000, 299), 12.99);
});
