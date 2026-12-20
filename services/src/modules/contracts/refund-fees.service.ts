/**
 * Who pays TradeSafe's refund fee when a contract is cancelled:
 *   - the client asked to cancel: TradeSafe keeps it back from their refund
 *   - the pro cancelled, or an admin found them at fault: it comes off their next bookings
 *   - anything else (TradeSafe's side, CoverPro's mistake): CoverPro, so nothing is recorded
 * Nobody is charged more than the amount they were shown first.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import { contract_disputes, contracts, refund_fees } from "../../database/schema.js";
import { sendNotification } from "../../events/publisher.js";
import { ApiError } from "../../utils/api-error.js";
import type { ListingOwner } from "../listings/listings.owner.js";
import { getTradeSafeTransaction } from "../tradesafe/tradesafe.api.js";
import { recoveryFor, refundFeeOf } from "./refund-fee-rules.js";

type Executor = Pick<typeof db, "execute">;

export const rand = (value: number) =>
  `R${value.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What cancelling this contract now would cost. Zero when CoverPro's team refunds it by hand. */
export const quoteRefundFee = async (contract: {
  tradesafeTransactionId: string | null;
  refundable: number;
  releasedMilestones: number;
}) => {
  if (!contract.tradesafeTransactionId || contract.refundable <= 0) return 0;
  if (contract.releasedMilestones > 0) return 0;
  try {
    const transaction = await getTradeSafeTransaction(contract.tradesafeTransactionId);
    return Math.min(refundFeeOf(transaction), contract.refundable);
  } catch (error) {
    await logger.error({
      message: "Refund fee could not be worked out",
      eventName: "tradesafe.refund_fee.quote_failed",
      attributes: {
        "tradesafe.transaction_id": contract.tradesafeTransactionId,
        "error.message": error instanceof Error ? error.message : String(error),
      },
    });
    throw new ApiError(502, "We couldn't reach TradeSafe to check the refund fee. Please try again.");
  }
};

/** The person must have seen at least the fee they're about to be charged. */
export const assertFeeSeen = (fee: number, seen: number) => {
  if (fee > seen) {
    throw new ApiError(
      409,
      `A refund fee of ${rand(fee)} applies. Please reload the page to see it, then try again.`,
    );
  }
};

const ownerFilter = (owner: ListingOwner, table: "c" | "b") => {
  const column = (name: string) => sql.raw(`${table}.${name}`);
  return "freelancerId" in owner
    ? sql`${column("freelancer_id")} = ${owner.freelancerId}`
    : sql`${column("agency_id")} = ${owner.agencyId}`;
};

/**
 * Refund fees a pro still owes. Bookings they accepted count as repaying theirs, unless the
 * booking fell through; if its contract was cancelled, only the part already paid out counts.
 */
export const outstandingRefundFees = async (owner: ListingOwner, executor: Executor = db) => {
  const result = await executor.execute(sql`
    select
      coalesce((
        select sum(f.amount) from refund_fees f
        join contracts c on c.id = f.contract_id
        where f.payer = 'PRO' and f.waived_at is null and ${ownerFilter(owner, "c")}
      ), 0) - coalesce((
        select sum(case when c.status = 'CANCELLED' then b.refund_fee_recovery * coalesce((
            select sum(m.amount) from contract_milestones m
            where m.contract_id = c.id and m.status = 'COMPLETED'
          ), 0) / c.total_amount
          else b.refund_fee_recovery end)
        from service_bookings b
        left join contracts c on c.booking_id = b.id
        where b.refund_fee_recovery > 0 and b.status in ('ACCEPTED', 'PAID')
          and ${ownerFilter(owner, "b")}
      ), 0) as outstanding
  `);
  const [row] = result.rows as { outstanding: string }[];
  return Math.max(0, Math.round(Number(row?.outstanding ?? 0) * 100) / 100);
};

/** Makes accepting bookings and waiving fees take turns, per pro, until the transaction ends. */
export const lockRefundFees = (owner: ListingOwner, executor: Executor) => {
  const key = `refund-fees:${"freelancerId" in owner ? owner.freelancerId : owner.agencyId}`;
  return executor.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
};

export const recoveryForBooking = async (
  owner: ListingOwner,
  price: number,
  executor: Executor = db,
) => recoveryFor(price, await outstandingRefundFees(owner, executor));

// ---------------------------------------------------------------------------
// Admin, through a dispute on the contract

type DisputedContract = {
  id: string;
  title: string;
  status: string;
  totalAmount: string;
  freelancerId: string | null;
  agencyId: string | null;
};

const contractOfDispute = async (disputeId: string) => {
  const [row] = (await db
    .select({
      id: contracts.id,
      title: contracts.title,
      status: contracts.status,
      totalAmount: contracts.total_amount,
      freelancerId: contracts.freelancer_id,
      agencyId: contracts.agency_id,
    })
    .from(contract_disputes)
    .innerJoin(contracts, eq(contracts.id, contract_disputes.contract_id))
    .where(eq(contract_disputes.id, disputeId))
    .limit(1)) as DisputedContract[];
  if (!row) throw new ApiError(404, "Dispute not found.");
  return row;
};

const tellPro = (
  contract: DisputedContract,
  notification: { type: string; title: string; message: string },
) =>
  sendNotification({
    ...notification,
    ...(contract.agencyId
      ? { agencyId: contract.agencyId }
      : { recipientId: contract.freelancerId! }),
    link: `/contracts?contractId=${contract.id}`,
    metadata: { contractId: contract.id },
  });

/** Charges the pro the refund fee of a contract that was cancelled through a dispute. */
export const chargeProRefundFee = async (disputeId: string, amount: number) => {
  const contract = await contractOfDispute(disputeId);
  if (contract.status !== "CANCELLED") {
    throw new ApiError(409, "Cancel and refund the contract first. There's no refund fee before that.");
  }
  if (amount > Number(contract.totalAmount)) {
    throw new ApiError(400, "The fee can't be more than the contract was worth.");
  }
  const [charged] = (await db
    .insert(refund_fees)
    .values({ contract_id: contract.id, payer: "PRO", amount: amount.toFixed(2) })
    .onConflictDoNothing()
    .returning({ id: refund_fees.id })) as { id: string }[];
  if (!charged) throw new ApiError(409, "A refund fee was already recorded for this contract.");
  await tellPro(contract, {
    type: "REFUND_FEE_CHARGED",
    title: "Refund fee",
    message: `CoverPro decided that you cover the ${rand(amount)} refund fee for “${contract.title}”. It comes off your next bookings.`,
  });
};

/** Lets the pro off, as long as no booking is repaying the fee yet. */
export const waiveProRefundFee = async (disputeId: string) => {
  const contract = await contractOfDispute(disputeId);
  const owner: ListingOwner = contract.agencyId
    ? { agencyId: contract.agencyId }
    : { freelancerId: contract.freelancerId! };
  const amount = await db.transaction(async (transaction) => {
    await lockRefundFees(owner, transaction);
    const outstanding = await outstandingRefundFees(owner, transaction);
    const [waived] = (await transaction
      .update(refund_fees)
      .set({ waived_at: new Date() })
      .where(
        and(
          eq(refund_fees.contract_id, contract.id),
          eq(refund_fees.payer, "PRO"),
          isNull(refund_fees.waived_at),
        ),
      )
      .returning({ amount: refund_fees.amount })) as { amount: string }[];
    if (!waived) throw new ApiError(404, "There's no refund fee to waive on this contract.");
    // Throwing undoes the update.
    if (outstanding < Number(waived.amount)) {
      throw new ApiError(409, "One of the pro's bookings is already repaying this fee.");
    }
    return Number(waived.amount);
  });
  await tellPro(contract, {
    type: "REFUND_FEE_WAIVED",
    title: "Refund fee waived",
    message: `You no longer have to cover the ${rand(amount)} refund fee for “${contract.title}”.`,
  });
};
