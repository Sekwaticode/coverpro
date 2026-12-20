/**
 * Everything needed to decide a dispute: what was agreed, what was paid, the work that was
 * handed in, the chat, and what each side says about it. Admins can read a chat only
 * through a dispute on its contract. Nothing here moves money (see disputes.service).
 */
import { createClerkClient } from "@clerk/backend";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { env } from "../../config/env.js";
import { db } from "../../database/client.js";
import {
  accounts,
  admin_users,
  agency_metadata,
  client_metadata,
  contract_cancellation_requests,
  contract_disputes,
  contract_milestones,
  contracts,
  dispute_entries,
  earning_history,
  job_posts,
  messages,
  proposals,
  refund_fees,
  service_bookings,
  service_listings,
  type StoredFile,
} from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import { deleteDocuments } from "../../utils/upload-documents.js";
import { storeFiles } from "../../utils/uploaded-files.js";
import { readMessages } from "../messaging/messaging.service.js";
import { getTradeSafeTransaction } from "../tradesafe/tradesafe.api.js";
import {
  loadContract,
  notifyClient,
  notifyPro,
  postContractMessage,
} from "./cancellation.service.js";
import { assertParty, type DisputeActor } from "./disputes.service.js";

export type RequestedFrom = "CLIENT" | "PRO" | "BOTH";

const loadDispute = async (disputeId: string, contractId?: string) => {
  const [dispute] = (await db
    .select()
    .from(contract_disputes)
    .where(
      and(
        eq(contract_disputes.id, disputeId),
        contractId ? eq(contract_disputes.contract_id, contractId) : undefined,
      ),
    )
    .limit(1)) as (typeof contract_disputes.$inferSelect)[];
  if (!dispute) throw new ApiError(404, "Dispute not found.");
  return dispute;
};

const assertOpen = (dispute: { status: string }) => {
  if (dispute.status !== "OPEN") throw new ApiError(409, "This dispute is already closed.");
};

// ---------------------------------------------------------------------------
// Client and pro

/** Statements and CoverPro's requests. Both sides see the same; the team's notes are left out. */
export const getPartyEntries = async (
  contractId: string,
  disputeId: string,
  party: DisputeActor,
) => {
  assertParty(await loadContract(contractId), party);
  await loadDispute(disputeId, contractId);
  return db
    .select({
      id: dispute_entries.id,
      kind: dispute_entries.kind,
      authorRole: dispute_entries.author_role,
      requestedFrom: dispute_entries.requested_from,
      body: dispute_entries.body,
      files: dispute_entries.files,
      createdAt: dispute_entries.created_at,
    })
    .from(dispute_entries)
    .where(and(eq(dispute_entries.dispute_id, disputeId), ne(dispute_entries.kind, "NOTE")))
    .orderBy(asc(dispute_entries.created_at));
};

export const addStatement = async (
  contractId: string,
  disputeId: string,
  party: DisputeActor,
  input: { body: string; files: StoredFile[] },
) => {
  const contract = await loadContract(contractId);
  assertParty(contract, party);
  assertOpen(await loadDispute(disputeId, contractId));

  const { documents, uploadedIds } = await storeFiles(`disputes/${disputeId}`, input.files);
  try {
    await db.insert(dispute_entries).values({
      dispute_id: disputeId,
      kind: "STATEMENT",
      author_role: party.role,
      author_id: party.role === "PRO" ? party.actor.userId : party.userId,
      body: input.body,
      files: documents,
    });
  } catch (error) {
    await deleteDocuments(uploadedIds);
    throw error;
  }

  const notification = {
    type: "CONTRACT_DISPUTE_STATEMENT",
    title: "New information in your dispute",
    message: `The ${party.role === "CLIENT" ? "client" : "pro"} added information to the dispute on “${contract.title}”. Open the contract to read it and respond.`,
  };
  await (party.role === "PRO"
    ? notifyClient(contract, notification)
    : notifyPro(contract, notification));
};

// ---------------------------------------------------------------------------
// Admin

/** Saves a private note, or asks one or both sides for something (e.g. the finished work). */
export const addAdminEntry = async (
  disputeId: string,
  adminId: string,
  input:
    | { kind: "NOTE"; body: string }
    | { kind: "REQUEST"; requestedFrom: RequestedFrom; body: string },
) => {
  const dispute = await loadDispute(disputeId);
  // Notes can still be added afterwards, e.g. how the refund went.
  if (input.kind === "REQUEST") assertOpen(dispute);

  await db.insert(dispute_entries).values({
    dispute_id: disputeId,
    kind: input.kind,
    author_role: "ADMIN",
    admin_id: adminId,
    requested_from: input.kind === "REQUEST" ? input.requestedFrom : null,
    body: input.body,
  });
  if (input.kind === "NOTE") return;

  const contract = await loadContract(dispute.contract_id);
  const who = { CLIENT: "the client", PRO: "the pro", BOTH: "both sides" }[input.requestedFrom];
  await postContractMessage(
    contract,
    null,
    "CONTRACT_DISPUTE_INFO_REQUESTED",
    `CoverPro asked ${who} for more information about the dispute: ${input.body}`,
    input.requestedFrom !== "PRO",
  );
  const notification = {
    type: "CONTRACT_DISPUTE_INFO_REQUESTED",
    title: "CoverPro needs something from you",
    message: `About the dispute on “${contract.title}”: ${input.body}\nOpen the contract to reply and upload files.`,
  };
  if (input.requestedFrom !== "PRO") await notifyClient(contract, notification);
  if (input.requestedFrom !== "CLIENT") await notifyPro(contract, notification);
};

/** Display names, best effort: without Clerk the case still opens. */
const namesOf = async (ids: string[]) => {
  const names = new Map<string, string>();
  if (!ids.length || !env.clerkSecretKey) return names;
  try {
    const { data } = await createClerkClient({ secretKey: env.clerkSecretKey }).users.getUserList({
      userId: ids,
      limit: ids.length,
    });
    for (const user of data) if (user.fullName) names.set(user.id, user.fullName);
  } catch {
    // Emails are shown instead.
  }
  return names;
};

/** What TradeSafe itself says about the escrow right now; null if it can't be reached. */
const liveEscrow = async (transactionId: string | null) => {
  if (!transactionId) return null;
  try {
    const transaction = await getTradeSafeTransaction(transactionId);
    return {
      state: transaction.state as string,
      allocations: new Map(transaction.allocations.map((item) => [item.id, item.state])),
    };
  } catch {
    return null;
  }
};

/** What was agreed: the booking (or, for older contracts, the job post and proposal). */
const getAgreement = async (contract: typeof contracts.$inferSelect) => {
  if (contract.booking_id) {
    const [row] = (await db
      .select({ booking: service_bookings, listing: service_listings })
      .from(service_bookings)
      .leftJoin(service_listings, eq(service_listings.id, service_bookings.listing_id))
      .where(eq(service_bookings.id, contract.booking_id))) as {
      booking: typeof service_bookings.$inferSelect;
      listing: typeof service_listings.$inferSelect | null;
    }[];
    if (!row) return null;
    const { booking, listing } = row;
    return {
      type: "BOOKING" as const,
      price: Number(booking.price),
      // Copied from the listing when the client sent the request, so these can't change.
      milestones: booking.milestones,
      clientNote: booking.note,
      preferredStart: booking.preferred_start,
      requestedAt: booking.created_at,
      acceptedAt: booking.responded_at,
      // The listing as it is now; the pro may have edited it since.
      listing: listing && {
        title: listing.title,
        description: listing.description,
        deliveryDays: listing.delivery_days,
        editedSinceBooking: listing.updated_at > booking.created_at,
      },
    };
  }
  if (!contract.proposal_id) return null;
  const [job] = (await db
    .select({
      coverLetter: proposals.cover_letter,
      bidAmount: proposals.bid_amount,
      duration: proposals.duration,
      jobTitle: job_posts.title,
      jobDescription: job_posts.description,
    })
    .from(proposals)
    .innerJoin(job_posts, eq(job_posts.id, proposals.job_id))
    .where(eq(proposals.id, contract.proposal_id))) as {
    coverLetter: string;
    bidAmount: string;
    duration: string;
    jobTitle: string;
    jobDescription: string;
  }[];
  return job ? { type: "JOB" as const, ...job, bidAmount: Number(job.bidAmount) } : null;
};

type WorkEvent = {
  id: string;
  type: string | null;
  payload: Record<string, unknown> | null;
  createdAt: Date;
};

/** Every hand-in and change request, not just the latest one kept on the milestone. */
const getWorkEvents = async (conversationId: string | null) =>
  conversationId
    ? ((await db
        .select({
          id: messages.id,
          type: messages.event_type,
          payload: messages.event_payload,
          createdAt: messages.created_at,
        })
        .from(messages)
        .where(
          and(
            eq(messages.conversation_id, conversationId),
            inArray(messages.event_type, ["MILESTONE_SUBMITTED", "MILESTONE_CHANGES_REQUESTED"]),
          ),
        )
        .orderBy(asc(messages.created_at))) as WorkEvent[])
    : [];

const cents = (value: string) => Math.round(Number(value) * 100);
const sum = (rows: { amount: string }[]) =>
  rows.reduce((total, row) => total + cents(row.amount), 0) / 100;

export const getDisputeCase = async (disputeId: string) => {
  const dispute = await loadDispute(disputeId);
  const [contract] = (await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, dispute.contract_id))
    .limit(1)) as (typeof contracts.$inferSelect)[];
  if (!contract) throw new ApiError(404, "Contract not found.");

  const partyIds = [contract.client_id, contract.freelancer_id].filter((id): id is string =>
    Boolean(id),
  );
  const [people, names, agencies, companies, milestones, earnings] = await Promise.all([
    db
      .select({ id: accounts.auth_id, email: accounts.email })
      .from(accounts)
      .where(inArray(accounts.auth_id, partyIds)) as Promise<{ id: string; email: string }[]>,
    namesOf(partyIds),
    contract.agency_id
      ? (db
          .select({ name: agency_metadata.name })
          .from(agency_metadata)
          .where(eq(agency_metadata.id, contract.agency_id)) as Promise<{ name: string }[]>)
      : [],
    db
      .select({ name: client_metadata.company_name })
      .from(client_metadata)
      .where(eq(client_metadata.auth_id, contract.client_id)) as Promise<{ name: string | null }[]>,
    db
      .select()
      .from(contract_milestones)
      .where(eq(contract_milestones.contract_id, contract.id))
      .orderBy(asc(contract_milestones.position)) as Promise<
      (typeof contract_milestones.$inferSelect)[]
    >,
    db
      .select()
      .from(earning_history)
      .where(eq(earning_history.contract_id, contract.id)) as Promise<
      (typeof earning_history.$inferSelect)[]
    >,
  ]);
  const [
    agreement,
    cancellations,
    entries,
    otherDisputes,
    escrow,
    workEvents,
    [refundFee],
  ] = await Promise.all([
    getAgreement(contract),
    db
      .select()
      .from(contract_cancellation_requests)
      .where(eq(contract_cancellation_requests.contract_id, contract.id))
      .orderBy(asc(contract_cancellation_requests.created_at)) as Promise<
      (typeof contract_cancellation_requests.$inferSelect)[]
    >,
    db
      .select({ entry: dispute_entries, adminName: admin_users.name })
      .from(dispute_entries)
      .leftJoin(admin_users, eq(admin_users.id, dispute_entries.admin_id))
      .where(eq(dispute_entries.dispute_id, dispute.id))
      .orderBy(asc(dispute_entries.created_at)) as Promise<
      { entry: typeof dispute_entries.$inferSelect; adminName: string | null }[]
    >,
    db
      .select()
      .from(contract_disputes)
      .where(
        and(eq(contract_disputes.contract_id, contract.id), ne(contract_disputes.id, dispute.id)),
      )
      .orderBy(desc(contract_disputes.created_at)) as Promise<
      (typeof contract_disputes.$inferSelect)[]
    >,
    liveEscrow(contract.tradesafe_transaction_id),
    getWorkEvents(contract.conversation_id),
    db.select().from(refund_fees).where(eq(refund_fees.contract_id, contract.id)) as Promise<
      (typeof refund_fees.$inferSelect)[]
    >,
  ]);

  const emails = new Map(people.map(({ id, email }) => [id, email]));
  const earningOf = new Map(earnings.map((row) => [row.milestone_id, row]));
  const funded = milestones.filter((item) => item.funded_at);

  return {
    dispute: {
      id: dispute.id,
      kind: dispute.kind,
      status: dispute.status,
      openedByRole: dispute.opened_by_role,
      reason: dispute.reason,
      resolution: dispute.resolution,
      tradesafeDisputed: dispute.tradesafe_disputed,
      createdAt: dispute.created_at,
      resolvedAt: dispute.resolved_at,
    },
    contract: {
      id: contract.id,
      title: contract.title,
      status: contract.status,
      totalAmount: Number(contract.total_amount),
      startedAt: contract.started_at,
      createdAt: contract.created_at,
      tradesafeTransactionId: contract.tradesafe_transaction_id,
      tradesafeState: escrow?.state ?? null,
    },
    client: {
      name: names.get(contract.client_id) ?? companies[0]?.name ?? "Client",
      email: emails.get(contract.client_id) ?? null,
    },
    pro: {
      name: contract.agency_id
        ? (agencies[0]?.name ?? "Agency")
        : (names.get(contract.freelancer_id ?? "") ?? "Pro"),
      email: emails.get(contract.freelancer_id ?? "") ?? null,
      type: contract.agency_id ? "Agency" : "Freelancer",
    },
    payments: {
      funded: sum(funded),
      released: sum(milestones.filter((item) => item.status === "COMPLETED")),
      inEscrow: sum(
        funded.filter((item) => item.status !== "COMPLETED" && item.status !== "CANCELLED"),
      ),
    },
    milestones: milestones.map((item) => {
      const earning = earningOf.get(item.id);
      const events = workEvents.filter((event) => event.payload?.milestoneId === item.id);
      return {
        id: item.id,
        title: item.title,
        amount: Number(item.amount),
        dueDate: item.due_date,
        status: item.status,
        fundedAt: item.funded_at,
        approvedAt: item.status === "COMPLETED" ? item.completed_at : null,
        tradesafeState: escrow?.allocations.get(item.tradesafe_allocation_id ?? "") ?? null,
        // What the pro gets once CoverPro's and TradeSafe's fees are taken off.
        proReceives: earning
          ? (cents(earning.amount) -
              cents(earning.platform_fee_amount) -
              cents(earning.escrow_fee_amount)) /
            100
          : null,
        work: events.map((event) => ({
          id: event.id,
          type: event.type === "MILESTONE_SUBMITTED" ? "SUBMITTED" : "CHANGES_REQUESTED",
          createdAt: event.createdAt,
          message: (event.payload?.submissionMessage ?? event.payload?.feedback ?? null) as
            | string
            | null,
          deliveryLink: (event.payload?.submissionDeliveryLink ?? null) as string | null,
          files: (event.payload?.submissionFiles ?? []) as StoredFile[],
        })),
      };
    }),
    agreement,
    refundFee: refundFee
      ? {
          payer: refundFee.payer,
          amount: Number(refundFee.amount),
          waivedAt: refundFee.waived_at,
        }
      : null,
    cancellationRequests: cancellations.map((row) => ({
      id: row.id,
      reason: row.reason,
      status: row.status,
      responseNote: row.response_note,
      createdAt: row.created_at,
    })),
    entries: entries.map(({ entry, adminName }) => ({
      id: entry.id,
      kind: entry.kind,
      authorRole: entry.author_role,
      adminName,
      requestedFrom: entry.requested_from,
      body: entry.body,
      files: entry.files,
      createdAt: entry.created_at,
    })),
    otherDisputes: otherDisputes.map((row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      reason: row.reason,
      resolution: row.resolution,
      createdAt: row.created_at,
    })),
  };
};

/** The contract's chat, a page at a time, for an admin looking at its dispute. */
export const getDisputeMessages = async (disputeId: string, cursor?: string) => {
  const dispute = await loadDispute(disputeId);
  const contract = await loadContract(dispute.contract_id);
  if (!contract.conversationId) return { messages: [], nextCursor: null };

  const page = await readMessages(contract.conversationId, cursor, 50);
  return {
    nextCursor: page.nextCursor,
    messages: page.messages.map((message) => ({
      id: message.id,
      // Everyone who isn't the client is on the pro's side (an agency can have several people).
      senderRole: !message.senderId
        ? "SYSTEM"
        : message.senderId === contract.clientId
          ? "CLIENT"
          : "PRO",
      isEvent: message.messageType === "SYSTEM_EVENT",
      eventType: message.eventType,
      body: message.body,
      createdAt: message.createdAt,
      files: message.attachments.map(
        (file: typeof import("../../database/schema.js").message_attachments.$inferSelect) => ({
          fileId: file.storage_key,
          fileUrl: file.file_url,
          fileName: file.file_name,
          mimeType: file.mime_type,
          fileSize: file.file_size,
        }),
      ),
    })),
  };
};
