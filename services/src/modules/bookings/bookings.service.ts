import { createClerkClient } from "@clerk/backend";
import { and, desc, eq, inArray, or, type SQL } from "drizzle-orm";
import { env } from "../../config/env.js";
import { db } from "../../database/client.js";
import {
  accounts,
  agency_metadata,
  contracts,
  conversation_participants,
  conversations,
  service_bookings,
  service_listings,
  tradesafe_transactions,
} from "../../database/schema.js";
import { sendNotification } from "../../events/publisher.js";
import { ApiError } from "../../utils/api-error.js";
import type { ListingMilestone } from "../../database/schema.js";
import { getListingOwners, ownerNotSuspended } from "../listings/listings.service.js";
import type { ListingOwner } from "../listings/listings.owner.js";
import { getAgencyIdForMember } from "../agency/agency.service.js";
import { logger } from "../../config/logger.js";
import { sendMessage } from "../messaging/messaging.service.js";
import { getClientTradeSafeToken } from "../contracts/contracts.service.js";
import {
  cancelTradeSafeTransaction,
  CLOSED_STATES,
  createEscrowTransaction,
  getCheckoutLink,
  getPlatformToken,
  getTradeSafeTransaction,
  UNPAID_STATES,
} from "../tradesafe/tradesafe.api.js";
import { getSellerToken, hasPayoutDetails } from "../tradesafe/tradesafe.payouts.js";
import { MIN_SERVICE_PRICE, PLATFORM_FEE_RATE } from "../../config/constants.js";
import { agentFeePercent, recoveryFor } from "../contracts/refund-fee-rules.js";
import {
  assertFeeSeen,
  lockRefundFees,
  outstandingRefundFees,
  recoveryForBooking,
} from "../contracts/refund-fees.service.js";

type BookingRow = typeof service_bookings.$inferSelect;
type ListingRow = typeof service_listings.$inferSelect;

export type BookingStatus = "REQUESTED" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "PAID";
const OPEN_STATUSES: BookingStatus[] = ["REQUESTED", "ACCEPTED"];

const ownerCondition = (owner: ListingOwner) =>
  "freelancerId" in owner
    ? eq(service_bookings.freelancer_id, owner.freelancerId)
    : eq(service_bookings.agency_id, owner.agencyId);

/** Services from before the minimum price may still be below what TradeSafe accepts. */
const assertPayable = (price: string) => {
  if (Number(price) < MIN_SERVICE_PRICE) {
    throw new ApiError(
      409,
      `This service costs less than R${MIN_SERVICE_PRICE}, the minimum for escrow, so it can't be booked.`,
    );
  }
};

const fromRow = (row: BookingRow) => ({
  id: row.id,
  listingId: row.listing_id,
  title: row.title,
  price: Number(row.price),
  milestones: row.milestones,
  note: row.note,
  preferredStart: row.preferred_start,
  status: row.status as BookingStatus,
  declineReason: row.decline_reason,
  conversationId: row.conversation_id,
  respondedAt: row.responded_at,
  createdAt: row.created_at,
});

const clerkNames = async (ids: string[]) => {
  const names = new Map<string, { name: string; imageUrl: string | null }>();
  if (!ids.length || !env.clerkSecretKey) return names;
  try {
    const { data } = await createClerkClient({ secretKey: env.clerkSecretKey }).users.getUserList({
      userId: ids,
      limit: ids.length,
    });
    for (const user of data) {
      names.set(user.id, { name: user.fullName || "Client", imageUrl: user.imageUrl || null });
    }
  } catch {
    // Fall back to generic names.
  }
  return names;
};

/** Notification target for the pro side of a booking. Links are relative to that dashboard. */
const proRecipient = (row: Pick<BookingRow, "freelancer_id" | "agency_id">) =>
  row.agency_id ? { agencyId: row.agency_id } : { recipientId: row.freelancer_id! };

export const requestBooking = async (
  clientId: string,
  input: { listingId: string; note: string | null; preferredStart: string | null },
) => {
  const [listing]: ListingRow[] = await db
    .select()
    .from(service_listings)
    .where(and(eq(service_listings.id, input.listingId), ownerNotSuspended))
    .limit(1);
  if (!listing || listing.status !== "ACTIVE") {
    throw new ApiError(404, "This service is no longer available.");
  }
  assertPayable(listing.price);
  if (
    listing.freelancer_id === clientId ||
    (listing.agency_id && (await getAgencyIdForMember(clientId)) === listing.agency_id)
  ) {
    throw new ApiError(403, "You can't book your own service.");
  }

  // Several open requests for one service are fine: a client can need the same job done twice.
  const [booking] = await db
    .insert(service_bookings)
    .values({
      listing_id: listing.id,
      client_id: clientId,
      freelancer_id: listing.freelancer_id,
      agency_id: listing.agency_id,
      title: listing.title,
      price: listing.price,
      milestones: listing.milestones,
      note: input.note,
      preferred_start: input.preferredStart,
    })
    .returning();
  const created = booking as BookingRow;

  const clientName = (await clerkNames([clientId])).get(clientId)?.name ?? "A client";
  await sendNotification({
    ...proRecipient(created),
    type: "BOOKING_REQUESTED",
    title: "New booking request",
    message: `${clientName} wants to book “${created.title}”.`,
    link: "/bookings",
    metadata: { bookingId: created.id },
  });

  return fromRow(created);
};

/** Contract IDs for paid bookings, keyed by booking ID. */
const contractsFor = async (rows: BookingRow[]) => {
  const paid = rows.filter((row) => row.status === "PAID").map((row) => row.id);
  if (!paid.length) return new Map<string, string>();
  const links = (await db
    .select({ bookingId: contracts.booking_id, contractId: contracts.id })
    .from(contracts)
    .where(inArray(contracts.booking_id, paid))) as { bookingId: string; contractId: string }[];
  return new Map(links.map((link) => [link.bookingId, link.contractId]));
};

export const getClientBookings = async (clientId: string) => {
  const rows: BookingRow[] = await db
    .select()
    .from(service_bookings)
    .where(eq(service_bookings.client_id, clientId))
    .orderBy(desc(service_bookings.created_at));
  const [owners, contractIds] = await Promise.all([getListingOwners(rows), contractsFor(rows)]);
  return rows.map((row) => ({
    ...fromRow(row),
    contractId: contractIds.get(row.id) ?? null,
    pro: owners.get(row.id) ?? null,
  }));
};

export const getReceivedBookings = async (owner: ListingOwner) => {
  const rows: BookingRow[] = await db
    .select()
    .from(service_bookings)
    .where(ownerCondition(owner))
    .orderBy(desc(service_bookings.created_at));
  const [names, contractIds, owed] = await Promise.all([
    clerkNames([...new Set(rows.map((row) => row.client_id))]),
    contractsFor(rows),
    outstandingRefundFees(owner),
  ]);
  return rows.map((row) => ({
    ...fromRow(row),
    contractId: contractIds.get(row.id) ?? null,
    // Earlier refund fees that come off this booking; for a new request, if accepted now.
    refundFeeRecovery:
      row.status === "REQUESTED"
        ? recoveryFor(Number(row.price), owed)
        : Number(row.refund_fee_recovery),
    client: {
      name: names.get(row.client_id)?.name ?? "Client",
      avatarUrl: names.get(row.client_id)?.imageUrl ?? null,
    },
  }));
};

const findOwnedBooking = async (owner: ListingOwner, id: string) => {
  const [row]: BookingRow[] = await db
    .select()
    .from(service_bookings)
    .where(and(eq(service_bookings.id, id), ownerCondition(owner)))
    .limit(1);
  if (!row) throw new ApiError(404, "Booking not found.");
  return row;
};

/** Opens (or reuses) the chat between the client and the pro/agency for this booking. */
const openBookingConversation = async (booking: BookingRow) =>
  db.transaction(async (transaction) => {
    const contextKey = `booking:${booking.id}`;
    const [created] = (await transaction
      .insert(conversations)
      .values({ context_key: contextKey })
      .onConflictDoNothing({ target: conversations.context_key })
      .returning({ id: conversations.id })) as { id: string }[];
    const conversation =
      created ??
      (
        await transaction
          .select({ id: conversations.id })
          .from(conversations)
          .where(eq(conversations.context_key, contextKey))
          .limit(1)
      )[0];
    if (!conversation) throw new ApiError(500, "Chat could not be created.");

    await transaction
      .insert(conversation_participants)
      .values([
        {
          conversation_id: conversation.id,
          account_id: booking.client_id,
          participant_type: "CLIENT",
        },
        booking.agency_id
          ? {
              conversation_id: conversation.id,
              agency_id: booking.agency_id,
              participant_type: "AGENCY",
            }
          : {
              conversation_id: conversation.id,
              account_id: booking.freelancer_id!,
              participant_type: "FREELANCER",
            },
      ])
      .onConflictDoNothing();
    return conversation.id;
  });

/**
 * Pro agrees to consider the request: a chat opens with the client's request as the
 * first message, followed by the pro's acceptance. `feeSeen` is how much of their earlier
 * refund fees their screen said this booking repays.
 */
export const acceptBooking = async (
  owner: ListingOwner,
  actorId: string,
  id: string,
  feeSeen: number,
) => {
  const booking = await findOwnedBooking(owner, id);
  // The client pays right after acceptance, so the seller must be able to receive funds.
  if (!(await hasPayoutDetails(owner))) {
    throw new ApiError(
      409,
      "Add your payout details before accepting bookings, so you can be paid from escrow.",
    );
  }
  if (booking.status !== "REQUESTED") {
    throw new ApiError(409, "This request has already been answered.");
  }
  assertPayable(booking.price);
  const price = Number(booking.price);
  assertFeeSeen(await recoveryForBooking(owner, price), feeSeen);

  const conversationId = await openBookingConversation(booking);
  const [updated] = await db.transaction(async (transaction) => {
    // One at a time, so two bookings can't both repay the same fee.
    await lockRefundFees(owner, transaction);
    const recovery = await recoveryForBooking(owner, price, transaction);
    assertFeeSeen(recovery, feeSeen);
    return transaction
      .update(service_bookings)
      .set({
        status: "ACCEPTED",
        conversation_id: conversationId,
        refund_fee_recovery: recovery.toFixed(2),
        responded_at: new Date(),
        updated_at: new Date(),
      })
      .where(and(eq(service_bookings.id, id), eq(service_bookings.status, "REQUESTED")))
      .returning();
  });
  if (!updated) throw new ApiError(409, "This request has already been answered.");

  const requestLines = [`Booking request: “${booking.title}” (R${Number(booking.price).toLocaleString("en-ZA")})`];
  if (booking.preferred_start) requestLines.push(`Preferred start: ${booking.preferred_start}`);
  if (booking.note) requestLines.push("", booking.note);
  await sendMessage(conversationId, booking.client_id, {
    body: requestLines.join("\n"),
    attachments: [],
  });
  await sendMessage(conversationId, actorId, {
    body: `I've accepted your request for “${booking.title}”. Let's chat here about the details before you pay into escrow.`,
    attachments: [],
  });

  await sendNotification({
    recipientId: booking.client_id,
    type: "BOOKING_ACCEPTED",
    title: "Booking request accepted",
    message: `Your request for “${booking.title}” was accepted. You can now chat with the pro.`,
    link: `/messages?conversationId=${conversationId}`,
    metadata: { bookingId: booking.id, conversationId },
  });

  return fromRow(updated as BookingRow);
};

export const declineBooking = async (owner: ListingOwner, id: string, reason: string | null) => {
  const booking = await findOwnedBooking(owner, id);
  if (booking.status !== "REQUESTED") {
    throw new ApiError(409, "This request has already been answered.");
  }
  const [updated] = await db
    .update(service_bookings)
    .set({
      status: "DECLINED",
      decline_reason: reason,
      responded_at: new Date(),
      updated_at: new Date(),
    })
    .where(and(eq(service_bookings.id, id), eq(service_bookings.status, "REQUESTED")))
    .returning();
  if (!updated) throw new ApiError(409, "This request has already been answered.");

  await sendNotification({
    recipientId: booking.client_id,
    type: "BOOKING_DECLINED",
    title: "Booking request declined",
    message: `Your request for “${booking.title}” was declined.`,
    link: "/bookings",
    metadata: { bookingId: booking.id },
  });
  return fromRow(updated as BookingRow);
};

/** Asks TradeSafe where a payment really stands; our stored state can be out of date. */
const livePaymentState = async (transactionId: string) => {
  try {
    return (await getTradeSafeTransaction(transactionId)).state;
  } catch (error) {
    await logger.error({
      message: "TradeSafe transaction lookup failed",
      eventName: "tradesafe.transaction.lookup_failed",
      attributes: {
        "tradesafe.transaction_id": transactionId,
        "error.message": error instanceof Error ? error.message : String(error),
      },
    });
    throw new ApiError(502, "We couldn't reach TradeSafe to check this payment. Please try again.");
  }
};

/** No money goes into escrow for a pro who is suspended or gone. */
const assertProActive = async (booking: BookingRow) => {
  const [pro] = (await db
    .select({ suspendedAt: accounts.suspended_at })
    .from(accounts)
    .leftJoin(agency_metadata, eq(agency_metadata.owner_id, accounts.auth_id))
    .where(
      booking.agency_id
        ? eq(agency_metadata.id, booking.agency_id)
        : eq(accounts.auth_id, booking.freelancer_id!),
    )
    .limit(1)) as { suspendedAt: Date | null }[];
  if (!pro || pro.suspendedAt) {
    throw new ApiError(409, "This pro is no longer available. Please cancel this booking.");
  }
};

/**
 * Closes a request or an accepted booking that hasn't been paid, and kills any checkout
 * link. Refuses once money is moving.
 */
const closeUnpaidBooking = async (id: string, party: SQL, reason: string) =>
  // The lock keeps a payment from being started, or a contract created, meanwhile.
  db.transaction(async (transaction) => {
    const [booking]: BookingRow[] = await transaction
      .select()
      .from(service_bookings)
      .where(
        and(
          eq(service_bookings.id, id),
          party,
          inArray(service_bookings.status, OPEN_STATUSES),
        ),
      )
      .for("update");
    if (!booking) throw new ApiError(404, "Open booking request not found.");

    const payments = (await transaction
      .select({ transactionId: tradesafe_transactions.transaction_id })
      .from(tradesafe_transactions)
      .where(eq(tradesafe_transactions.booking_id, id))) as { transactionId: string }[];
    for (const { transactionId } of payments) {
      const state = await livePaymentState(transactionId);
      if (CLOSED_STATES.has(state)) continue;
      // Once money is moving through TradeSafe, the booking can't simply be cancelled.
      if (!UNPAID_STATES.has(state)) {
        throw new ApiError(
          409,
          "Your payment is already being processed, so this booking can't be cancelled.",
        );
      }
      try {
        // Kills the checkout link, so it can't be paid later.
        const cancelled = await cancelTradeSafeTransaction(
          transactionId,
          reason,
        );
        await transaction
          .update(tradesafe_transactions)
          .set({ state: cancelled, updated_at: new Date() })
          .where(eq(tradesafe_transactions.transaction_id, transactionId));
      } catch (error) {
        // Not fatal: a late payment on a cancelled booking is refunded when it arrives.
        await logger.error({
          message: "Unpaid escrow could not be cancelled",
          eventName: "tradesafe.transaction.cancel_failed",
          attributes: {
            "tradesafe.transaction_id": transactionId,
            "coverpro.booking_id": id,
            "error.message": error instanceof Error ? error.message : String(error),
          },
        });
      }
    }

    const [row] = await transaction
      .update(service_bookings)
      .set({ status: "CANCELLED", updated_at: new Date() })
      .where(eq(service_bookings.id, id))
      .returning();
    return row as BookingRow;
  });

export const cancelBooking = async (clientId: string, id: string) => {
  const updated = await closeUnpaidBooking(
    id,
    eq(service_bookings.client_id, clientId),
    "Booking cancelled by the client before payment",
  );
  await sendNotification({
    ...proRecipient(updated),
    type: "BOOKING_CANCELLED",
    title: "Booking request cancelled",
    message: `The client cancelled their request for “${updated.title}”.`,
    link: "/bookings",
    metadata: { bookingId: updated.id },
  });
  return fromRow(updated);
};

/** Closes all of someone's unpaid bookings, on either side, when they delete their account. */
export const closeBookingsOfAccount = async (accountId: string) => {
  const party = or(
    eq(service_bookings.client_id, accountId),
    eq(service_bookings.freelancer_id, accountId),
  )!;
  const open = (await db
    .select({ id: service_bookings.id })
    .from(service_bookings)
    .where(and(party, inArray(service_bookings.status, OPEN_STATUSES)))) as { id: string }[];
  for (const { id } of open) {
    const booking = await closeUnpaidBooking(id, party, "An account was closed before payment");
    const notification = {
      type: "BOOKING_CANCELLED",
      title: "Booking cancelled",
      message: `“${booking.title}” was cancelled because the other person closed their account.`,
      link: "/bookings",
      metadata: { bookingId: booking.id },
    };
    await sendNotification(
      booking.client_id === accountId
        ? { ...notification, ...proRecipient(booking) }
        : { ...notification, recipientId: booking.client_id },
    );
  }
};

// TradeSafe's minimum; delivery is only completed once the client approves.
const BOOKING_INSPECTION_DAYS = 1;

/**
 * Starts payment for an accepted booking: escrows the whole service in one TradeSafe
 * transaction (one allocation per milestone) and returns the checkout link. TradeSafe's
 * FUNDS_RECEIVED callback then creates the contract (see createContractFromBooking).
 */
export const createBookingCheckout = async (clientId: string, bookingId: string) => {
  const [found]: BookingRow[] = await db
    .select()
    .from(service_bookings)
    .where(and(eq(service_bookings.id, bookingId), eq(service_bookings.client_id, clientId)))
    .limit(1);
  if (!found) throw new ApiError(404, "Booking not found.");
  await assertProActive(found);

  // Seller = the pro or agency (paid out to their bank); CoverPro is the AGENT and
  // takes its commission from the seller's side. Looked up before the transaction below,
  // which must not wait for a second database connection.
  const [buyerToken, sellerToken, agentToken] = await Promise.all([
    getClientTradeSafeToken(clientId),
    getSellerToken(
      found.agency_id ? { agencyId: found.agency_id } : { freelancerId: found.freelancer_id! },
    ),
    getPlatformToken(),
  ]);

  // One payment attempt at a time per booking, so it can never have two payable escrows.
  const transactionId = await db.transaction(async (transaction) => {
    const [booking]: BookingRow[] = await transaction
      .select()
      .from(service_bookings)
      .where(eq(service_bookings.id, bookingId))
      .for("update");
    if (!booking) throw new ApiError(404, "Booking not found.");
    if (booking.status === "PAID") throw new ApiError(409, "This booking is already paid.");
    if (booking.status !== "ACCEPTED") {
      throw new ApiError(409, "You can pay once the pro has accepted your request.");
    }

    // Reuse an unpaid escrow from an earlier attempt instead of creating a duplicate.
    const attempts = (await transaction
      .select({ transactionId: tradesafe_transactions.transaction_id })
      .from(tradesafe_transactions)
      .where(eq(tradesafe_transactions.booking_id, booking.id))
      .orderBy(desc(tradesafe_transactions.created_at))) as { transactionId: string }[];
    let reusable: string | null = null;
    for (const attempt of attempts) {
      const state = await livePaymentState(attempt.transactionId);
      if (CLOSED_STATES.has(state)) continue;
      if (!UNPAID_STATES.has(state)) {
        throw new ApiError(409, "Payment for this booking is already being processed.");
      }
      reusable ??= attempt.transactionId;
    }
    if (reusable) return reusable;

    const amounts = booking.milestones.map((milestone: ListingMilestone) =>
      Number(milestone.amount),
    );
    let elapsedDays = 0;
    const escrow = await createEscrowTransaction({
      title: booking.title,
      description: `CoverPro booking: ${booking.title}`,
      // Earlier attempts that were closed keep their reference.
      reference: attempts.length ? `CPB-${booking.id}-${attempts.length + 1}` : `CPB-${booking.id}`,
      buyerToken,
      sellerToken,
      agent: {
        token: agentToken,
        feePercent: agentFeePercent(
          PLATFORM_FEE_RATE,
          Number(booking.price),
          Number(booking.refund_fee_recovery),
        ),
      },
      allocations: booking.milestones.map((milestone: ListingMilestone, position: number) => {
        elapsedDays += milestone.days;
        return {
          title: milestone.title,
          description: milestone.description || milestone.title,
          value: amounts[position]!,
          daysToDeliver: elapsedDays,
          daysToInspect: BOOKING_INSPECTION_DAYS,
        };
      }),
    });

    await transaction.insert(tradesafe_transactions).values({
      transaction_id: escrow.id,
      booking_id: booking.id,
      client_id: clientId,
      amount: amounts.reduce((total: number, amount: number) => total + amount, 0).toFixed(2),
      allocation_ids: escrow.allocationIds,
      state: escrow.state,
    });
    return escrow.id;
  });

  return getCheckoutLink(transactionId);
};
