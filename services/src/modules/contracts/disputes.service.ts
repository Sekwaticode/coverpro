/**
 * Disputes. Either side can open one on an active contract when they can't agree. It
 * pauses auto-approval and goes to CoverPro's team, who sort it out with both sides and
 * TradeSafe, then record the outcome. Refund cases (see cancellation.service) share this.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import {
  accounts,
  contract_disputes,
  contract_milestones,
  contracts,
} from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import { disputeAllocation, getTradeSafeTransaction, holdsMoney } from "../tradesafe/tradesafe.api.js";
import {
  assertPro,
  cancelContract,
  loadContract,
  notifyClient,
  notifyPro,
  postContractMessage,
  type ContractForCancel,
  type ProActor,
} from "./cancellation.service.js";

export type DisputeActor =
  | { role: "CLIENT"; userId: string }
  | { role: "PRO"; actor: ProActor };

const assertParty = (contract: ContractForCancel, party: DisputeActor) => {
  if (party.role === "PRO") assertPro(contract, party.actor);
  else if (contract.clientId !== party.userId) throw new ApiError(404, "Contract not found.");
};

/**
 * Work that was approved but is still in TradeSafe's inspection period can be held by
 * TradeSafe's own dispute. Best effort: TradeSafe may only accept that from the client's
 * link, in which case CoverPro's team takes it up with them.
 */
const disputeOnTradeSafe = async (contract: ContractForCancel, reason: string) => {
  if (!contract.tradesafeTransactionId) return false;
  try {
    const transaction = await getTradeSafeTransaction(contract.tradesafeTransactionId);
    const pending = transaction.allocations.filter((item) => item.state === "PENDING_ACCEPTANCE");
    for (const allocation of pending) await disputeAllocation(allocation.id, reason.slice(0, 500));
    return pending.length > 0;
  } catch (error) {
    await logger.error({
      message: "TradeSafe dispute could not be opened",
      eventName: "tradesafe.allocation.dispute_failed",
      attributes: {
        "coverpro.contract_id": contract.id,
        "tradesafe.transaction_id": contract.tradesafeTransactionId,
        "error.message": error instanceof Error ? error.message : String(error),
      },
    });
    return false;
  }
};

export const openDispute = async (contractId: string, party: DisputeActor, reason: string) => {
  const contract = await loadContract(contractId);
  assertParty(contract, party);
  if (contract.status !== "ACTIVE") {
    throw new ApiError(409, "Only active contracts can be disputed.");
  }

  const userId = party.role === "PRO" ? party.actor.userId : party.userId;
  const [dispute] = (await db
    .insert(contract_disputes)
    .values({
      contract_id: contract.id,
      opened_by_role: party.role,
      opened_by: userId,
      reason,
    })
    .onConflictDoNothing()
    .returning({ id: contract_disputes.id })) as { id: string }[];
  if (!dispute) throw new ApiError(409, "There is already an open dispute on this contract.");

  if (party.role === "CLIENT" && (await disputeOnTradeSafe(contract, reason))) {
    await db
      .update(contract_disputes)
      .set({ tradesafe_disputed: true })
      .where(eq(contract_disputes.id, dispute.id));
  }

  // Error level so it raises an alert: someone has to act on it.
  await logger.error({
    message: "Dispute opened",
    eventName: "contract.dispute.opened",
    attributes: {
      "coverpro.contract_id": contract.id,
      "coverpro.dispute_id": dispute.id,
      "coverpro.dispute_role": party.role,
    },
  });

  const who = party.role === "CLIENT" ? "The client" : "The pro";
  await postContractMessage(
    contract,
    userId,
    "CONTRACT_DISPUTE_OPENED",
    `${who} opened a dispute. CoverPro will help resolve it; automatic approval is paused. Reason: ${reason}`,
    party.role === "PRO",
  );
  const notification = {
    type: "CONTRACT_DISPUTE_OPENED",
    title: "Dispute opened",
    message: `${who} opened a dispute on “${contract.title}”. CoverPro will be in touch.`,
  };
  await (party.role === "PRO" ? notifyClient(contract, notification) : notifyPro(contract, notification));
  return { disputeId: dispute.id };
};

/** Whoever opened a dispute can drop it, unless TradeSafe's own process has started. */
export const withdrawDispute = async (
  contractId: string,
  disputeId: string,
  party: DisputeActor,
) => {
  const contract = await loadContract(contractId);
  assertParty(contract, party);
  const [withdrawn] = (await db
    .update(contract_disputes)
    .set({ status: "WITHDRAWN", resolved_at: new Date() })
    .where(
      and(
        eq(contract_disputes.id, disputeId),
        eq(contract_disputes.contract_id, contract.id),
        eq(contract_disputes.kind, "DISPUTE"),
        eq(contract_disputes.opened_by_role, party.role),
        eq(contract_disputes.status, "OPEN"),
        eq(contract_disputes.tradesafe_disputed, false),
      ),
    )
    .returning({ id: contract_disputes.id })) as { id: string }[];
  if (!withdrawn) throw new ApiError(409, "This dispute can't be withdrawn.");

  const who = party.role === "CLIENT" ? "The client" : "The pro";
  await postContractMessage(
    contract,
    party.role === "PRO" ? party.actor.userId : party.userId,
    "CONTRACT_DISPUTE_WITHDRAWN",
    `${who} withdrew their dispute.`,
    party.role === "PRO",
  );
  const notification = {
    type: "CONTRACT_DISPUTE_WITHDRAWN",
    title: "Dispute withdrawn",
    message: `${who} withdrew their dispute on “${contract.title}”.`,
  };
  await (party.role === "PRO" ? notifyClient(contract, notification) : notifyPro(contract, notification));
};

// ---------------------------------------------------------------------------
// Admin

/** Cancelling here moves no money, so TradeSafe must already have returned it. */
const assertEscrowReturned = async (contractId: string) => {
  const { tradesafeTransactionId } = await loadContract(contractId);
  if (!tradesafeTransactionId) return;
  const transaction = await getTradeSafeTransaction(tradesafeTransactionId).catch(() => null);
  if (!transaction) {
    throw new ApiError(502, "We couldn't check this escrow with TradeSafe. Please try again.");
  }
  if (holdsMoney(transaction)) {
    throw new ApiError(
      409,
      `TradeSafe still holds money for this contract (${transaction.state}). Refund it with TradeSafe first, then cancel the contract here.`,
    );
  }
};

export const getDisputes = async (page: { limit: number; offset: number }) => {
  const rows = await db
    .select({
      id: contract_disputes.id,
      kind: contract_disputes.kind,
      status: contract_disputes.status,
      openedByRole: contract_disputes.opened_by_role,
      openedByEmail: accounts.email,
      reason: contract_disputes.reason,
      resolution: contract_disputes.resolution,
      tradesafeDisputed: contract_disputes.tradesafe_disputed,
      createdAt: contract_disputes.created_at,
      resolvedAt: contract_disputes.resolved_at,
      contractId: contracts.id,
      contractTitle: contracts.title,
      contractStatus: contracts.status,
      tradesafeTransactionId: contracts.tradesafe_transaction_id,
      totalAmount: contracts.total_amount,
      refundable: sql<string>`coalesce((
        select sum(${contract_milestones.amount}) from ${contract_milestones}
        where ${contract_milestones.contract_id} = ${contracts.id}
          and ${contract_milestones.status} not in ('COMPLETED', 'CANCELLED')
      ), 0)`,
    })
    .from(contract_disputes)
    .innerJoin(contracts, eq(contracts.id, contract_disputes.contract_id))
    .innerJoin(accounts, eq(accounts.auth_id, contract_disputes.opened_by))
    // Open ones first.
    .orderBy(sql`${contract_disputes.status} = 'OPEN' desc`, desc(contract_disputes.created_at))
    .limit(page.limit + 1)
    .offset(page.offset);
  return {
    results: rows.slice(0, page.limit).map((row) => ({
      ...row,
      totalAmount: Number(row.totalAmount),
      refundable: Number(row.refundable),
    })),
    hasMore: rows.length > page.limit,
  };
};

/**
 * Records the outcome. `cancelContract` also ends the contract in CoverPro, for when the
 * remaining escrow was refunded directly with TradeSafe; it moves no money itself.
 */
export const resolveDispute = async (
  disputeId: string,
  adminId: string,
  input: { resolution: string; cancelContract: boolean },
) => {
  const [dispute] = (await db
    .select({ contractId: contract_disputes.contract_id })
    .from(contract_disputes)
    .where(and(eq(contract_disputes.id, disputeId), eq(contract_disputes.status, "OPEN")))
    .limit(1)) as { contractId: string }[];
  if (!dispute) throw new ApiError(404, "Open dispute not found.");

  // First: if the contract can't be cancelled, the dispute stays open.
  if (input.cancelContract) {
    await assertEscrowReturned(dispute.contractId);
    await cancelContract(dispute.contractId, {
      by: "TRADESAFE",
      actorId: null,
      reason: input.resolution,
    });
  }
  // Cancelling closes the dispute too, so don't require it to still be open.
  await db
    .update(contract_disputes)
    .set({
      status: "RESOLVED",
      resolution: input.resolution,
      resolved_by: adminId,
      resolved_at: new Date(),
    })
    .where(eq(contract_disputes.id, disputeId));

  if (input.cancelContract) return;
  const contract = await loadContract(dispute.contractId);
  await postContractMessage(
    contract,
    null,
    "CONTRACT_DISPUTE_RESOLVED",
    `CoverPro resolved the dispute: ${input.resolution}`,
    true,
  );
  const notification = {
    type: "CONTRACT_DISPUTE_RESOLVED",
    title: "Dispute resolved",
    message: `CoverPro resolved the dispute on “${contract.title}”: ${input.resolution}`,
  };
  await notifyClient(contract, notification);
  await notifyPro(contract, notification);
};
