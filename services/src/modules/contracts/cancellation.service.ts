/**
 * Cancelling contracts. Rules:
 *   - The pro (or agency) can cancel an active contract at any time.
 *   - The client sends a cancellation request; the pro accepts (contract is cancelled)
 *     or declines. The client can withdraw an open request.
 *   - TradeSafe refunds whatever is still in escrow to the client. Milestones already
 *     released stay with the pro.
 *   - TradeSafe's refund fee is paid by whoever wanted to cancel (see refund-fees.service).
 *   - A transaction cancelled on TradeSafe's side is mirrored here (see tradesafe.service).
 */
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import {
  agency_earning,
  client_spents,
  contract_cancellation_requests,
  contract_disputes,
  contract_milestones,
  contracts,
  conversation_participants,
  conversations,
  freelancer_earning,
  messages,
  refund_fees,
} from "../../database/schema.js";
import { sendNotification } from "../../events/publisher.js";
import { ApiError } from "../../utils/api-error.js";
import { emitConversationUpdate } from "../messaging/messaging.socket.js";
import { cancelTradeSafeTransaction } from "../tradesafe/tradesafe.api.js";
import { assertFeeSeen, quoteRefundFee, rand } from "./refund-fees.service.js";

export type CancelledBy = "PRO" | "CLIENT" | "TRADESAFE";
export type ProActor = { userId: string; agencyId?: string | null };

const CANCELLABLE = ["ACTIVE", "PENDING"] as const;

export type ContractForCancel = {
  id: string;
  title: string;
  status: string;
  clientId: string;
  freelancerId: string | null;
  agencyId: string | null;
  conversationId: string | null;
  tradesafeTransactionId: string | null;
  /** Escrowed amount not yet released to the pro. */
  refundable: number;
  /** Milestones paid for but not completed on an old contract made before escrow. */
  fundedOpen: number;
  /** Milestones already approved (released, or being released, to the pro). */
  releasedMilestones: number;
};

export const loadContract = async (contractId: string): Promise<ContractForCancel> => {
  const [row] = (await db
    .select({
      id: contracts.id,
      title: contracts.title,
      status: contracts.status,
      clientId: contracts.client_id,
      freelancerId: contracts.freelancer_id,
      agencyId: contracts.agency_id,
      conversationId: contracts.conversation_id,
      tradesafeTransactionId: contracts.tradesafe_transaction_id,
      // Written out with table names: Drizzle leaves them off columns in a query without
      // joins, so inside these subqueries "id" would mean the milestone's own id.
      refundable: sql<string>`coalesce((
        select sum(item.amount) from contract_milestones item
        where item.contract_id = contracts.id
          and item.status not in ('COMPLETED', 'CANCELLED')
      ), 0)`,
      fundedOpen: sql<number>`(
        select count(*)::int from contract_milestones item
        where item.contract_id = contracts.id
          and item.funded_at is not null
          and item.status not in ('COMPLETED', 'CANCELLED')
      )`,
      releasedMilestones: sql<number>`(
        select count(*)::int from contract_milestones item
        where item.contract_id = contracts.id
          and item.status = 'COMPLETED'
      )`,
    })
    .from(contracts)
    .where(eq(contracts.id, contractId))
    .limit(1)) as (Omit<ContractForCancel, "refundable"> & { refundable: string })[];
  if (!row) throw new ApiError(404, "Contract not found.");
  return { ...row, refundable: Number(row.refundable) };
};

export const assertPro = (contract: ContractForCancel, actor: ProActor) => {
  const owns = actor.agencyId
    ? contract.agencyId === actor.agencyId
    : contract.freelancerId === actor.userId;
  if (!owns) throw new ApiError(404, "Contract not found.");
};

const assertCancellable = (contract: ContractForCancel) => {
  if (!(CANCELLABLE as readonly string[]).includes(contract.status)) {
    throw new ApiError(409, "Only active contracts can be cancelled.");
  }
};

/** Posts a system message to the contract chat and bumps unread for the other side. */
export const postContractMessage = async (
  contract: ContractForCancel,
  senderId: string | null,
  eventType: string,
  body: string,
  notifyClient: boolean,
) => {
  if (!contract.conversationId) return;
  const conversationId = contract.conversationId;
  await db.transaction(async (transaction) => {
    const [message] = (await transaction
      .insert(messages)
      .values({
        conversation_id: conversationId,
        sender_id: senderId,
        message_type: "SYSTEM_EVENT",
        body,
        event_type: eventType,
        event_payload: { contractId: contract.id, title: contract.title },
      })
      .returning({ id: messages.id, createdAt: messages.created_at })) as {
      id: string;
      createdAt: Date;
    }[];
    if (!message) return;
    await transaction
      .update(conversations)
      .set({ last_message_id: message.id, last_message_at: message.createdAt, updated_at: new Date() })
      .where(eq(conversations.id, conversationId));
    await transaction
      .update(conversation_participants)
      .set({ unread_count: sql`${conversation_participants.unread_count} + 1` })
      .where(
        and(
          eq(conversation_participants.conversation_id, conversationId),
          notifyClient
            ? eq(conversation_participants.participant_type, "CLIENT")
            : ne(conversation_participants.participant_type, "CLIENT"),
        ),
      );
  });
  await emitConversationUpdate(conversationId, senderId ?? undefined);
};

export const notifyPro = async (
  contract: ContractForCancel,
  notification: { type: string; title: string; message: string },
) => {
  const base = {
    ...notification,
    link: `/contracts?contractId=${contract.id}`,
    metadata: { contractId: contract.id },
  };
  if (contract.agencyId) {
    await sendNotification({ ...base, agencyId: contract.agencyId });
  } else if (contract.freelancerId) {
    await sendNotification({ ...base, recipientId: contract.freelancerId });
  }
};

export const notifyClient = (
  contract: ContractForCancel,
  notification: { type: string; title: string; message: string },
) =>
  sendNotification({
    ...notification,
    recipientId: contract.clientId,
    link: `/contracts?contractId=${contract.id}`,
    metadata: { contractId: contract.id },
  });

/** Hands a cancellation TradeSafe can't do automatically to CoverPro's team (once). */
const openRefundCase = async (
  contract: ContractForCancel,
  input: { by: CancelledBy; actorId: string | null; reason: string },
) => {
  const [opened] = (await db
    .insert(contract_disputes)
    .values({
      contract_id: contract.id,
      kind: "REFUND",
      // The actor is always on the pro's side: they cancelled, or accepted the client's request.
      opened_by_role: "PRO",
      opened_by: input.actorId!,
      reason: input.reason,
    })
    .onConflictDoNothing()
    .returning({ id: contract_disputes.id })) as { id: string }[];
  // Already with CoverPro's team.
  if (!opened) return;

  await logger.error({
    message: "Refund case opened: remaining escrow must be refunded manually",
    eventName: "contract.refund_case.opened",
    attributes: {
      "coverpro.contract_id": contract.id,
      "coverpro.dispute_id": opened.id,
      "tradesafe.transaction_id": contract.tradesafeTransactionId ?? "",
      "payment.amount": contract.refundable,
    },
  });
  await postContractMessage(
    contract,
    input.actorId,
    "CONTRACT_REFUND_CASE_OPENED",
    `Cancellation agreed. CoverPro is arranging the refund of ${rand(contract.refundable)} still in escrow. Reason: ${input.reason}`,
    true,
  );
  const notification = {
    type: "CONTRACT_REFUND_CASE_OPENED",
    title: "Refund being arranged",
    message: `CoverPro is arranging the refund of the remaining escrow on “${contract.title}”.`,
  };
  await notifyClient(contract, notification);
  await notifyPro(contract, notification);
};

/**
 * Cancels the contract: refunds unreleased escrow on TradeSafe (unless TradeSafe already
 * cancelled it), then records it. Returns the refunded amount.
 */
export const cancelContract = async (
  contractId: string,
  input: {
    by: CancelledBy;
    actorId: string | null;
    reason: string;
    /** TradeSafe's refund fee, when the client or the pro pays it. They've seen the amount. */
    fee?: { payer: "CLIENT" | "PRO"; amount: number };
  },
) => {
  const contract = await loadContract(contractId);
  assertCancellable(contract);
  const clientFee =
    input.fee?.payer === "CLIENT" ? Math.min(input.fee.amount, contract.refundable) : 0;
  const proFee = input.fee?.payer === "PRO" ? input.fee.amount : 0;
  const refunded = Math.round((contract.refundable - clientFee) * 100) / 100;

  if (input.by !== "TRADESAFE") {
    // Sandbox (Nov 2026): transactionCancel on a transaction with an already released
    // milestone failed AND left it in PAYMENT_ERROR. Until TradeSafe confirms how to
    // refund only the unreleased milestones, don't attempt it.
    if (contract.tradesafeTransactionId && contract.releasedMilestones > 0) {
      await openRefundCase(contract, input);
      throw new ApiError(
        409,
        "Part of this contract has already been paid out, so the rest can't be refunded automatically. We've opened a refund case: CoverPro will arrange it with TradeSafe and update you both here.",
      );
    }
    if (contract.tradesafeTransactionId) {
      try {
        await cancelTradeSafeTransaction(
          contract.tradesafeTransactionId,
          `Cancelled on CoverPro by the ${input.by === "PRO" ? "pro" : "client (agreed by the pro)"}: ${input.reason}`.slice(0, 500),
          clientFee,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await logger.error({
          message: "TradeSafe cancel failed",
          eventName: "tradesafe.transaction.cancel_failed",
          attributes: { "coverpro.contract_id": contract.id, "error.message": message },
        });
        const prefix = "TradeSafe API error: ";
        throw new ApiError(
          message.startsWith(prefix) ? 409 : 502,
          message.startsWith(prefix)
            ? `TradeSafe couldn't cancel this escrow: ${message.slice(prefix.length)}`
            : "We couldn't reach TradeSafe to cancel this escrow. Please try again.",
        );
      }
    } else if (contract.fundedOpen > 0) {
      // Contracts from before escrow have no automated refund.
      throw new ApiError(
        409,
        "This contract was paid before escrow was introduced. Please contact support to cancel it.",
      );
    }
  }

  const now = new Date();
  const cancelled = await db.transaction(async (transaction) => {
    const [updated] = (await transaction
      .update(contracts)
      .set({
        status: "CANCELLED",
        cancelled_at: now,
        cancelled_by: input.by,
        cancellation_reason: input.reason,
        updated_at: now,
      })
      .where(and(eq(contracts.id, contract.id), inArray(contracts.status, [...CANCELLABLE])))
      .returning({ id: contracts.id })) as { id: string }[];
    if (!updated) return false;

    await transaction
      .update(contract_milestones)
      .set({ status: "CANCELLED", updated_at: now })
      .where(
        and(
          eq(contract_milestones.contract_id, contract.id),
          ne(contract_milestones.status, "COMPLETED"),
        ),
      );

    if (clientFee > 0 || proFee > 0) {
      await transaction.insert(refund_fees).values({
        contract_id: contract.id,
        payer: clientFee > 0 ? "CLIENT" : "PRO",
        amount: (clientFee || proFee).toFixed(2),
      });
    }

    // An open client request is resolved by the cancellation.
    await transaction
      .update(contract_cancellation_requests)
      .set({ status: "ACCEPTED", responded_at: now })
      .where(
        and(
          eq(contract_cancellation_requests.contract_id, contract.id),
          eq(contract_cancellation_requests.status, "REQUESTED"),
        ),
      );

    // So is any dispute: there's nothing left to argue over.
    await transaction
      .update(contract_disputes)
      .set({
        status: "RESOLVED",
        resolution: "The contract was cancelled.",
        resolved_at: now,
      })
      .where(
        and(
          eq(contract_disputes.contract_id, contract.id),
          eq(contract_disputes.status, "OPEN"),
        ),
      );

    // Active contracts were counted as ongoing work for both sides.
    if (contract.status === "ACTIVE") {
      if (contract.agencyId) {
        await transaction
          .update(agency_earning)
          .set({ ongoing_jobs: sql`greatest(${agency_earning.ongoing_jobs} - 1, 0)`, updated_at: now })
          .where(eq(agency_earning.agency_id, contract.agencyId));
      } else if (contract.freelancerId) {
        await transaction
          .update(freelancer_earning)
          .set({ ongoing_jobs: sql`greatest(${freelancer_earning.ongoing_jobs} - 1, 0)`, updated_at: now })
          .where(eq(freelancer_earning.freelancer_id, contract.freelancerId));
      }
      await transaction
        .update(client_spents)
        .set({
          ongoing_contracts: sql`greatest(${client_spents.ongoing_contracts} - 1, 0)`,
          updated_at: now,
        })
        .where(eq(client_spents.client_id, contract.clientId));
    }
    return true;
  });
  if (!cancelled) throw new ApiError(409, "This contract was already cancelled or completed.");

  const inEscrow =
    clientFee > 0
      ? `${rand(refunded)} (${rand(contract.refundable)} in escrow, less the ${rand(clientFee)} refund fee)`
      : `${rand(refunded)} still in escrow`;
  const refund = contract.tradesafeTransactionId && contract.refundable > 0
    ? ` ${inEscrow} is being refunded to the client by TradeSafe.`
    : "";
  const who =
    input.by === "PRO"
      ? "The pro cancelled the contract"
      : input.by === "CLIENT"
        ? "The contract was cancelled at the client's request"
        : "TradeSafe cancelled this escrow";
  await postContractMessage(
    contract,
    input.actorId,
    "CONTRACT_CANCELLED",
    `${who}. Reason: ${input.reason}.${refund}`,
    input.by === "PRO",
  );

  const notification = {
    type: "CONTRACT_CANCELLED",
    title: "Contract cancelled",
    message: `“${contract.title}” was cancelled.${refund}`,
  };
  await notifyClient(contract, notification);
  await notifyPro(contract, {
    ...notification,
    message:
      proFee > 0
        ? `${notification.message} The ${rand(proFee)} refund fee comes off your next bookings.`
        : notification.message,
  });

  return { contractId: contract.id, refunded: contract.tradesafeTransactionId ? refunded : 0 };
};

/** The refund fee to show before someone cancels, or asks to. */
export const getCancellationFee = async (
  contractId: string,
  party: { clientId: string } | { pro: ProActor },
) => {
  const contract = await loadContract(contractId);
  if ("pro" in party) assertPro(contract, party.pro);
  else if (contract.clientId !== party.clientId) throw new ApiError(404, "Contract not found.");
  assertCancellable(contract);
  return { amount: await quoteRefundFee(contract) };
};

/** Pro cancels directly. `feeSeen` is the refund fee their screen showed. */
export const cancelContractAsPro = async (
  contractId: string,
  actor: ProActor,
  reason: string,
  feeSeen: number,
) => {
  const contract = await loadContract(contractId);
  assertPro(contract, actor);
  assertCancellable(contract);
  const amount = await quoteRefundFee(contract);
  assertFeeSeen(amount, feeSeen);
  return cancelContract(contractId, {
    by: "PRO",
    actorId: actor.userId,
    reason,
    fee: { payer: "PRO", amount },
  });
};

/** `feeSeen` is the refund fee the client's screen showed. */
export const requestCancellation = async (
  contractId: string,
  clientId: string,
  reason: string,
  feeSeen: number,
) => {
  const contract = await loadContract(contractId);
  if (contract.clientId !== clientId) throw new ApiError(404, "Contract not found.");
  assertCancellable(contract);
  const fee = await quoteRefundFee(contract);
  assertFeeSeen(fee, feeSeen);

  const [request] = (await db
    .insert(contract_cancellation_requests)
    .values({
      contract_id: contract.id,
      requested_by: clientId,
      reason,
      refund_fee: fee.toFixed(2),
    })
    .onConflictDoNothing()
    .returning({ id: contract_cancellation_requests.id })) as { id: string }[];
  if (!request) throw new ApiError(409, "You already have an open cancellation request.");

  await postContractMessage(
    contract,
    clientId,
    "CONTRACT_CANCELLATION_REQUESTED",
    `The client asked to cancel this contract. Reason: ${reason}`,
    false,
  );
  await notifyPro(contract, {
    type: "CONTRACT_CANCELLATION_REQUESTED",
    title: "Cancellation requested",
    message: `The client asked to cancel “${contract.title}”. Accept to refund their unreleased escrow, or decline.`,
  });
  return { requestId: request.id };
};

const findOpenRequest = async (contractId: string, requestId: string) => {
  const [request] = (await db
    .select({
      id: contract_cancellation_requests.id,
      reason: contract_cancellation_requests.reason,
      refundFee: contract_cancellation_requests.refund_fee,
    })
    .from(contract_cancellation_requests)
    .where(
      and(
        eq(contract_cancellation_requests.id, requestId),
        eq(contract_cancellation_requests.contract_id, contractId),
        eq(contract_cancellation_requests.status, "REQUESTED"),
      ),
    )
    .limit(1)) as { id: string; reason: string; refundFee: string | null }[];
  if (!request) throw new ApiError(404, "Open cancellation request not found.");
  return request;
};

export const respondToCancellation = async (
  contractId: string,
  requestId: string,
  actor: ProActor,
  accept: boolean,
  note: string | null,
) => {
  const contract = await loadContract(contractId);
  assertPro(contract, actor);
  const request = await findOpenRequest(contractId, requestId);

  if (accept) {
    if (note) {
      await db
        .update(contract_cancellation_requests)
        .set({ response_note: note })
        .where(eq(contract_cancellation_requests.id, request.id));
    }
    return cancelContract(contractId, {
      by: "CLIENT",
      actorId: actor.userId,
      reason: request.reason,
      // Never more than the client agreed to when they asked.
      fee: { payer: "CLIENT", amount: Number(request.refundFee ?? 0) },
    });
  }

  await db
    .update(contract_cancellation_requests)
    .set({ status: "DECLINED", response_note: note, responded_at: new Date() })
    .where(eq(contract_cancellation_requests.id, request.id));
  await postContractMessage(
    contract,
    actor.userId,
    "CONTRACT_CANCELLATION_DECLINED",
    `The pro declined the cancellation request.${note ? ` ${note}` : ""}`,
    true,
  );
  await notifyClient(contract, {
    type: "CONTRACT_CANCELLATION_DECLINED",
    title: "Cancellation declined",
    message: `The pro declined your request to cancel “${contract.title}”. Talk it through in the chat, or open a dispute on the contract if you can't agree.`,
  });
  return null;
};

export const withdrawCancellation = async (contractId: string, requestId: string, clientId: string) => {
  const contract = await loadContract(contractId);
  if (contract.clientId !== clientId) throw new ApiError(404, "Contract not found.");
  const request = await findOpenRequest(contractId, requestId);
  await db
    .update(contract_cancellation_requests)
    .set({ status: "WITHDRAWN", responded_at: new Date() })
    .where(eq(contract_cancellation_requests.id, request.id));
  await postContractMessage(
    contract,
    clientId,
    "CONTRACT_CANCELLATION_WITHDRAWN",
    "The client withdrew their cancellation request.",
    false,
  );
  await notifyPro(contract, {
    type: "CONTRACT_CANCELLATION_WITHDRAWN",
    title: "Cancellation withdrawn",
    message: `The client withdrew their request to cancel “${contract.title}”.`,
  });
};
