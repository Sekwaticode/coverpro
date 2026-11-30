import { eq } from "drizzle-orm";
import { logger } from "../../config/logger.js";
import { redis } from "../../config/redis.js";
import { db } from "../../database/client.js";
import {
  contract_milestones,
  contracts,
  tradesafe_transactions,
} from "../../database/schema.js";
import { sendNotification } from "../../events/publisher.js";
import { emitConversationUpdate } from "../messaging/messaging.socket.js";
import {
  createContractFromBooking,
  createContractFromTradeSafe,
  reviewContractMilestone,
} from "../contracts/contracts.service.js";
import { cancelContract } from "../contracts/cancellation.service.js";
import { ApiError } from "../../utils/api-error.js";
import {
  cancelTradeSafeTransaction,
  FUNDED_STATES,
  type TradeSafeTransaction,
} from "./tradesafe.api.js";

export { getTradeSafeTransaction } from "./tradesafe.api.js";

const PROCESSED_TTL_SECONDS = 60 * 60 * 24 * 7;

const processedKey = (transactionId: string, state: string) =>
  `tradesafe:callback:v2:${transactionId}:${state}`;

export const wasCallbackProcessed = async (
  transactionId: string,
  state: string,
): Promise<boolean> =>
  (await redis.exists(processedKey(transactionId, state))) === 1;

export const markCallbackProcessed = async (
  transactionId: string,
  state: string,
): Promise<void> => {
  await redis.set(processedKey(transactionId, state), "1", {
    expiration: { type: "EX", value: PROCESSED_TTL_SECONDS },
  });
};

const ONCE_TTL_SECONDS = 60 * 60 * 24 * 180;

/** True the first time it's called for `key`, so a message is only sent once. */
const firstTime = async (key: string) =>
  (await redis.set(`tradesafe:once:${key}`, "1", {
    condition: "NX",
    expiration: { type: "EX", value: ONCE_TTL_SECONDS },
  })) === "OK";

/**
 * Returns a payment that has no contract to go to: the booking was cancelled before it
 * arrived, or was already paid. Throws if TradeSafe can't cancel it, so it is retried.
 */
const refundUnusedPayment = async (
  transaction: TradeSafeTransaction,
  escrow: typeof tradesafe_transactions.$inferSelect,
  reason: "BOOKING_CLOSED" | "ALREADY_PAID",
) => {
  const attributes = {
    "tradesafe.transaction_id": transaction.id,
    "coverpro.booking_id": escrow.booking_id ?? "",
    "coverpro.refund_reason": reason,
    "payment.amount": Number(escrow.amount),
  };
  let state: string;
  try {
    state = await cancelTradeSafeTransaction(
      transaction.id,
      reason === "ALREADY_PAID"
        ? "Duplicate payment: this booking was already paid"
        : "The booking was cancelled before this payment arrived",
    );
  } catch (error) {
    await logger.error({
      message: "A payment without a contract could not be refunded automatically",
      eventName: "tradesafe.refund.failed",
      attributes: {
        ...attributes,
        "error.message": error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }

  await logger.warn({
    message: "Refunded a payment without a contract",
    eventName: "tradesafe.refund.started",
    attributes: { ...attributes, "tradesafe.state": state },
  });
  await sendNotification({
    recipientId: escrow.client_id,
    type: "ESCROW_REFUNDED",
    title: "Payment refunded",
    message:
      reason === "ALREADY_PAID"
        ? "You paid for the same booking twice. TradeSafe is refunding the second payment."
        : "Your payment arrived after the booking was cancelled. TradeSafe is refunding it.",
    link: "/bookings",
    metadata: { bookingId: escrow.booking_id, transactionId: transaction.id },
  });
};

/** Contract offer escrow is fully paid: create the contract (once). */
const onFundsReceived = async (
  transaction: TradeSafeTransaction,
  escrow: typeof tradesafe_transactions.$inferSelect,
) => {
  if (escrow.contract_id) return;

  const escrowed = transaction.allocations.reduce(
    (total, allocation) => total + Number(allocation.value),
    0,
  );

  const payment = {
    transactionId: transaction.id,
    clientId: escrow.client_id,
    amount: escrowed,
    escrowFee: transaction.calculation?.processingFeeTotal ?? null,
    allocationIds: escrow.allocation_ids,
  };
  // Escrow comes from either a booked service or a job proposal.
  let contractId: string | null = null;
  if (escrow.booking_id) {
    const result = await createContractFromBooking({ ...payment, bookingId: escrow.booking_id });
    if (result.outcome === "REFUND") {
      await refundUnusedPayment(transaction, escrow, result.reason);
      return;
    }
    contractId = result.contractId;
  } else if (escrow.proposal_id) {
    contractId =
      (await findContractId(transaction.id)) ??
      (await createContractFromTradeSafe({ ...payment, proposalId: escrow.proposal_id })) ??
      // Created meanwhile by another callback.
      (await findContractId(transaction.id));
    // The proposal's contract was paid for by a different transaction.
    if (!contractId) {
      await refundUnusedPayment(transaction, escrow, "ALREADY_PAID");
      return;
    }
  }

  if (contractId) {
    await db
      .update(tradesafe_transactions)
      .set({ contract_id: contractId, updated_at: new Date() })
      .where(eq(tradesafe_transactions.id, escrow.id));
  }
};

/**
 * Callback dedupe key: the transaction state alone isn't enough, because individual
 * milestones (allocations) change while the transaction stays e.g. INITIATED.
 */
export const callbackFingerprint = (transaction: TradeSafeTransaction) =>
  [transaction.state, ...transaction.allocations.map((a) => `${a.id}=${a.state}`)].join("|");

const findContractId = async (transactionId: string) =>
  (
    (await db
      .select({ id: contracts.id })
      .from(contracts)
      .where(eq(contracts.tradesafe_transaction_id, transactionId))
      .limit(1)) as { id: string }[]
  )[0]?.id ?? null;

type ContractMilestoneRow = {
  milestoneId: string;
  allocationId: string | null;
  status: string;
  paymentRequestedAt: Date | null;
  title: string;
  contractTitle: string;
  clientId: string;
  freelancerId: string | null;
  agencyId: string | null;
  conversationId: string | null;
};

const loadContractMilestones = async (contractId: string): Promise<ContractMilestoneRow[]> =>
  (await db
    .select({
      milestoneId: contract_milestones.id,
      allocationId: contract_milestones.tradesafe_allocation_id,
      status: contract_milestones.status,
      paymentRequestedAt: contract_milestones.payment_requested_at,
      title: contract_milestones.title,
      contractTitle: contracts.title,
      clientId: contracts.client_id,
      freelancerId: contracts.freelancer_id,
      agencyId: contracts.agency_id,
      conversationId: contracts.conversation_id,
    })
    .from(contract_milestones)
    .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
    .where(eq(contract_milestones.contract_id, contractId))) as ContractMilestoneRow[];

const RELEASED_ALLOCATION_STATES = new Set(["DELIVERED", "FUNDS_RELEASED"]);

/**
 * TradeSafe can release a milestone without CoverPro asking (the client accepted via
 * TradeSafe's email/SMS link, or the inspection period ran out). Record those as
 * approved so CoverPro matches escrow.
 */
const syncReleasedMilestones = async (transaction: TradeSafeTransaction, contractId: string) => {
  const milestones = await loadContractMilestones(contractId);
  for (const allocation of transaction.allocations) {
    if (!RELEASED_ALLOCATION_STATES.has(allocation.state)) continue;
    const milestone = milestones.find((item) => item.allocationId === allocation.id);
    if (!milestone) continue;

    // Approved in CoverPro and now actually paid out: let the pro know.
    if (allocation.state === "FUNDS_RELEASED" && milestone.status === "COMPLETED") {
      if (!(await firstTime(`released:${allocation.id}`))) continue;
      const released = {
        type: "PAYMENT_RELEASED",
        title: "Payment released",
        message: `TradeSafe released your payment for “${milestone.title}” to your bank account.`,
        link: `/contracts?contractId=${contractId}`,
        metadata: { contractId, milestoneId: milestone.milestoneId },
      };
      await sendNotification(
        milestone.agencyId
          ? { ...released, agencyId: milestone.agencyId }
          : { ...released, recipientId: milestone.freelancerId! },
      );
      continue;
    }

    // Released by TradeSafe before the client approved in CoverPro: record the approval.
    if (milestone.status !== "ACTIVE" || !milestone.paymentRequestedAt) continue;

    let result;
    try {
      result = await reviewContractMilestone(
        contractId,
        milestone.milestoneId,
        milestone.clientId,
        "APPROVE",
        undefined,
        { releasedByTradeSafe: true },
      );
    } catch (error) {
      // Approved in the meantime (client or auto-approve): nothing left to record.
      if (error instanceof ApiError && error.statusCode < 500) continue;
      throw error;
    }

    const notification = {
      type: "MILESTONE_APPROVED",
      title: "Milestone paid",
      message: `TradeSafe released the payment for “${milestone.title}”.`,
      link: `/contracts?contractId=${contractId}`,
      metadata: { contractId, milestoneId: milestone.milestoneId },
    };
    await sendNotification(
      milestone.agencyId
        ? { ...notification, agencyId: milestone.agencyId }
        : { ...notification, recipientId: result.freelancerId },
    );
    await sendNotification({ ...notification, recipientId: milestone.clientId });
    if (milestone.conversationId) await emitConversationUpdate(milestone.conversationId);
  }
};

const REFUND_STATES = new Set(["CANCELED", "REFUNDED", "ADMIN_CANCELED", "ADMIN_REFUNDED"]);
const DISPUTE_STATES = new Set(["DISPUTED", "DISPUTED_EXTENDED", "DISPUTED_RENEGOTIATE"]);

/** Disputes and refunds are handled by TradeSafe; make sure both sides know. */
const notifyEscrowProblems = async (transaction: TradeSafeTransaction, contractId: string) => {
  const disputed =
    DISPUTE_STATES.has(transaction.state) ||
    transaction.allocations.some((allocation) => allocation.state === "DISPUTED");
  const refunded = REFUND_STATES.has(transaction.state);
  if (!disputed && !refunded) return;

  if (refunded) {
    const [contract] = (await db
      .select({ status: contracts.status })
      .from(contracts)
      .where(eq(contracts.id, contractId))
      .limit(1)) as { status: string }[];
    // Cancelled from CoverPro: both sides were already told.
    if (!contract || contract.status === "CANCELLED") return;
    // Cancelled on TradeSafe's side (e.g. by TradeSafe admin): mirror it, which
    // also notifies both sides. A completed contract just gets the notice below.
    if (contract.status === "ACTIVE" || contract.status === "PENDING") {
      await cancelContract(contractId, {
        by: "TRADESAFE",
        actorId: null,
        reason: `TradeSafe marked the escrow ${transaction.state.toLowerCase().replace(/_/g, " ")}`,
      });
      return;
    }
  }

  const [milestone] = await loadContractMilestones(contractId);
  if (!milestone) return;
  if (!(await firstTime(`${refunded ? "refunded" : "disputed"}:${transaction.id}`))) return;
  const notification = {
    type: refunded ? "ESCROW_REFUNDED" : "ESCROW_DISPUTED",
    title: refunded ? "Escrow refunded" : "Escrow disputed",
    message: refunded
      ? `The escrow for “${milestone.contractTitle}” was cancelled and refunded by TradeSafe.`
      : `A dispute was opened on “${milestone.contractTitle}”. TradeSafe will contact both parties.`,
    link: `/contracts?contractId=${contractId}`,
    metadata: { contractId, tradesafeState: transaction.state },
  };
  await sendNotification({ ...notification, recipientId: milestone.clientId });
  await sendNotification(
    milestone.agencyId
      ? { ...notification, agencyId: milestone.agencyId }
      : { ...notification, recipientId: milestone.freelancerId! },
  );
};

const STUCK_STATES = new Set(["PAYMENT_ERROR", "LEGAL", "ADMIN_SUSPENDED"]);

/** Situations only a person can sort out with TradeSafe. */
const alertOnStuckEscrow = async (
  transaction: TradeSafeTransaction,
  escrow: typeof tradesafe_transactions.$inferSelect,
  contractId: string | null,
) => {
  const problem = STUCK_STATES.has(transaction.state)
    ? `TradeSafe put the escrow in ${transaction.state}`
    : transaction.state === "FUNDS_RELEASED" && !contractId
      ? "Escrow was paid out without a CoverPro contract"
      : null;
  if (!problem || !(await firstTime(`stuck:${transaction.id}:${transaction.state}`))) return;
  await logger.error({
    message: problem,
    eventName: "tradesafe.escrow.needs_attention",
    attributes: {
      "tradesafe.transaction_id": transaction.id,
      "tradesafe.state": transaction.state,
      "coverpro.contract_id": contractId ?? "",
      "coverpro.booking_id": escrow.booking_id ?? "",
      "payment.amount": Number(escrow.amount),
    },
  });
};

/**
 * Acts on a transaction whose state was confirmed with TradeSafe's API.
 */
export const handleTradeSafeTransactionUpdate = async (
  transaction: TradeSafeTransaction,
): Promise<void> => {
  const attributes = {
    "tradesafe.transaction_id": transaction.id,
    "tradesafe.reference": transaction.reference ?? "",
    "tradesafe.state": transaction.state,
    "tradesafe.allocation_state": transaction.allocations[0]?.state ?? "",
  };

  const [escrow] = (await db
    .select()
    .from(tradesafe_transactions)
    .where(eq(tradesafe_transactions.transaction_id, transaction.id))
    .limit(1)) as (typeof tradesafe_transactions.$inferSelect)[];

  if (!escrow) {
    // Not created by CoverPro's contract flow (e.g. the sandbox test script).
    await logger.info({
      message: "TradeSafe transaction updated (not linked to a contract offer)",
      eventName: "tradesafe.transaction.updated",
      attributes,
    });
    return;
  }

  // Any funded state, not just FUNDS_RECEIVED: a missed callback may only be noticed later.
  if (FUNDED_STATES.has(transaction.state)) {
    await onFundsReceived(transaction, escrow);
  }
  // FUNDS_DEPOSITED: manual EFT not cleared yet; nothing to do until FUNDS_RECEIVED.

  const contractId = escrow.contract_id ?? (await findContractId(transaction.id));
  if (contractId) {
    await syncReleasedMilestones(transaction, contractId);
    await notifyEscrowProblems(transaction, contractId);
  }
  await alertOnStuckEscrow(transaction, escrow, contractId);

  // Last, so a transaction whose update failed above is still picked up by reconciliation.
  await db
    .update(tradesafe_transactions)
    .set({ state: transaction.state, updated_at: new Date() })
    .where(eq(tradesafe_transactions.id, escrow.id));

  await logger.info({
    message: "TradeSafe transaction updated",
    eventName: "tradesafe.transaction.updated",
    attributes: {
      ...attributes,
      "coverpro.proposal_id": escrow.proposal_id ?? "",
      "coverpro.booking_id": escrow.booking_id ?? "",
    },
  });
};
