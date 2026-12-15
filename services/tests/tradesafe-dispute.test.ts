/** TradeSafe dispute mutation. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DISPUTE_ALLOCATION_MUTATION,
  disputeComment,
} from "../src/modules/tradesafe/tradesafe.api.js";

test("the dispute mutation sends the comment the schema requires", () => {
  // Schema (introspected 2026-12-15): allocationDisputeDelivery(id: ID!, comment: String!)
  assert.match(DISPUTE_ALLOCATION_MUTATION, /\$comment: String!/);
  assert.match(DISPUTE_ALLOCATION_MUTATION, /allocationDisputeDelivery\(id: \$id, comment: \$comment\)/);
});

test("a dispute comment is trimmed, capped at 500 characters, and never empty", () => {
  assert.equal(disputeComment("  Work not delivered  "), "Work not delivered");
  assert.equal(disputeComment("x".repeat(600)).length, 500);
  assert.throws(() => disputeComment("   "), /needs a comment/);
});
