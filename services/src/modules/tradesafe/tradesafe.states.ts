/**
 * TradeSafe state values, in one place. No imports, so it can be tested on its own.
 *
 * The enums below come from introspecting the sandbox schema on 2026-12-15
 * (scripts/tradesafe-sandbox-check.ts introspect). The schema spells it CANCELED;
 * TradeSafe's docs write CANCELLED, so every set that contains a cancelled state lists
 * both spellings.
 */

/** `State` enum: Transaction.state. */
export const TRANSACTION_STATES = [
  "CREATED",
  "INVITATION_SENT",
  "NEGOTIATION",
  "ACCEPTED",
  "PAYMENT_PENDING",
  "FUNDS_DEPOSITED",
  "PAYMENT_FAILED",
  "PAYMENT_ERROR",
  "FUNDS_RECEIVED",
  "INITIATED",
  "DELIVERED",
  "FUNDS_RELEASED",
  "CANCELED",
  "REFUNDED",
  "DECLINED",
  "DISPUTED",
  "ABANDONED",
  "LEGAL",
  "ADMIN_SUSPENDED",
  "ADMIN_CANCELED",
  "ADMIN_REFUNDED",
  "DISPUTED_EXTENDED",
  "DISPUTED_RENEGOTIATE",
] as const;

/** `AllocationState` enum: Allocation.state. */
export const ALLOCATION_STATES = [
  "CREATED",
  "INITIATED",
  "IN_TRANSIT",
  "PENDING_ACCEPTANCE",
  "DELIVERED",
  "RENEGOTIATION",
  "CANCELED",
  "DECLINED",
  "DISPUTED",
  "FUNDS_RELEASED",
] as const;

/** `AmendmentState` enum: Amendment.state. */
export const AMENDMENT_STATES = ["CREATED", "ACCEPTED", "DECLINED", "CANCELED"] as const;

export type TradeSafeTransactionState = (typeof TRANSACTION_STATES)[number] | (string & {});
export type TradeSafeAllocationState = (typeof ALLOCATION_STATES)[number] | (string & {});

/** Both spellings of TradeSafe's cancelled states. */
const CANCELLED_TRANSACTION = ["CANCELED", "CANCELLED", "ADMIN_CANCELED", "ADMIN_CANCELLED"];

// --- Transactions -----------------------------------------------------------

/** Not paid: the buyer can still use a checkout link. */
export const UNPAID_STATES: ReadonlySet<string> = new Set([
  "CREATED",
  "ACCEPTED",
  "PAYMENT_FAILED",
]);

/** Paid and cleared, and not (entirely) paid out or refunded yet. */
export const FUNDED_STATES: ReadonlySet<string> = new Set([
  "FUNDS_RECEIVED",
  "INITIATED",
  "DELIVERED",
]);

/** Closed without the money reaching the seller. */
export const CLOSED_STATES: ReadonlySet<string> = new Set([
  ...CANCELLED_TRANSACTION,
  "REFUNDED",
  "DECLINED",
  "ABANDONED",
  "ADMIN_REFUNDED",
]);

/** Cancelled or refunded: whatever was deposited went back to the buyer. */
export const REFUND_STATES: ReadonlySet<string> = new Set([
  ...CANCELLED_TRANSACTION,
  "REFUNDED",
  "ADMIN_REFUNDED",
]);

/** TradeSafe's own dispute process is running on the transaction. */
export const DISPUTE_STATES: ReadonlySet<string> = new Set([
  "DISPUTED",
  "DISPUTED_EXTENDED",
  "DISPUTED_RENEGOTIATE",
]);

/** Situations only a person can sort out with TradeSafe. */
export const STUCK_STATES: ReadonlySet<string> = new Set([
  "PAYMENT_ERROR",
  "LEGAL",
  "ADMIN_SUSPENDED",
]);

// --- Allocations (one per milestone) ------------------------------------------

/** Milestones whose money hasn't gone to the seller or back to the buyer. */
export const HELD_ALLOCATION_STATES: ReadonlySet<string> = new Set([
  "CREATED",
  "INITIATED",
  "IN_TRANSIT",
  "PENDING_ACCEPTANCE",
  // An amendment (partial refund) is waiting to be accepted; the money is still held.
  "RENEGOTIATION",
  "DISPUTED",
]);

/** Accepted: TradeSafe has released (or is releasing) the money to the seller. */
export const RELEASED_ALLOCATION_STATES: ReadonlySet<string> = new Set([
  "DELIVERED",
  "FUNDS_RELEASED",
]);

/** Whether TradeSafe still holds any of the client's money. */
export const holdsMoney = (transaction: {
  state: string;
  allocations: { state: string }[];
}) =>
  !CLOSED_STATES.has(transaction.state) &&
  transaction.allocations.some((allocation) => HELD_ALLOCATION_STATES.has(allocation.state));
