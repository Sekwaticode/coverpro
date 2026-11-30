/** Things people do with their own account: report others, ask for help, delete it. */
import { createClerkClient } from "@clerk/backend";
import { and, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { env } from "../../config/env.js";
import { imageKit } from "../../config/imageKit.js";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import {
  accounts,
  agency_invitations,
  agency_members,
  agency_metadata,
  board_tasks,
  client_metadata,
  contracts,
  email_outbox,
  freelancer_metadata,
  freelancer_portfolios,
  identity_verifications,
  job_posts,
  notifications,
  proposals,
  reports,
  service_bookings,
  service_listings,
  support_requests,
  tradesafe_transactions,
} from "../../database/schema.js";
import { forgetAccountAuth } from "../../middleware/auth.middleware.js";
import { consumeQuota } from "../../middleware/rate-limit.middleware.js";
import { ApiError } from "../../utils/api-error.js";
import { closeBookingsOfAccount } from "../bookings/bookings.service.js";
import { queueEmail } from "../email/email.service.js";
import { disconnectUser } from "../messaging/messaging.socket.js";
import { CLOSED_STATES } from "../tradesafe/tradesafe.api.js";

const DAY_SECONDS = 24 * 60 * 60;

// ---------------------------------------------------------------------------
// Reports

export const REPORT_TARGETS = ["LISTING", "FREELANCER", "AGENCY", "BOOKING"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export const REPORT_REASONS = ["SCAM", "ABUSE", "OFF_PLATFORM", "FAKE", "ILLEGAL", "OTHER"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

type Target = { accountId: string; label: string };

const agencyOwner = async (agencyId: string): Promise<string | null> =>
  (
    (await db
      .select({ ownerId: agency_metadata.owner_id })
      .from(agency_metadata)
      .where(eq(agency_metadata.id, agencyId))
      .limit(1)) as { ownerId: string }[]
  )[0]?.ownerId ?? null;

const findTarget = async (
  type: ReportTarget,
  id: string,
  reporterId: string,
): Promise<Target | null> => {
  if (type === "LISTING") {
    const [row] = (await db
      .select()
      .from(service_listings)
      .where(eq(service_listings.id, id))
      .limit(1)) as (typeof service_listings.$inferSelect)[];
    const accountId = row?.freelancer_id ?? (row?.agency_id ? await agencyOwner(row.agency_id) : null);
    return row && accountId ? { accountId, label: row.title } : null;
  }
  if (type === "FREELANCER") {
    const [row] = (await db
      .select({
        accountId: freelancer_metadata.auth_id,
        label: freelancer_metadata.professional_title,
      })
      .from(freelancer_metadata)
      .where(eq(freelancer_metadata.id, id))
      .limit(1)) as Target[];
    return row ?? null;
  }
  if (type === "AGENCY") {
    const [row] = (await db
      .select({ accountId: agency_metadata.owner_id, label: agency_metadata.name })
      .from(agency_metadata)
      .where(eq(agency_metadata.id, id))
      .limit(1)) as Target[];
    return row ?? null;
  }
  // A pro reporting the client behind a booking they received.
  const [booking] = (await db
    .select()
    .from(service_bookings)
    .where(eq(service_bookings.id, id))
    .limit(1)) as (typeof service_bookings.$inferSelect)[];
  if (!booking) return null;
  const isPro =
    booking.freelancer_id === reporterId ||
    (booking.agency_id &&
      (
        await db
          .select({ id: agency_members.id })
          .from(agency_members)
          .where(
            and(
              eq(agency_members.agency_id, booking.agency_id),
              eq(agency_members.freelancer_id, reporterId),
            ),
          )
          .limit(1)
      ).length > 0);
  return isPro ? { accountId: booking.client_id, label: `Client of “${booking.title}”` } : null;
};

export const createReport = async (
  reporterId: string,
  input: { targetType: ReportTarget; targetId: string; reason: ReportReason; details: string },
) => {
  const target = await findTarget(input.targetType, input.targetId, reporterId);
  if (!target) throw new ApiError(404, "What you're reporting wasn't found.");
  if (target.accountId === reporterId) throw new ApiError(400, "You can't report yourself.");
  await consumeQuota("report", reporterId, 20, DAY_SECONDS, "You've sent a lot of reports today.");

  const [created] = (await db
    .insert(reports)
    .values({
      reporter_id: reporterId,
      target_type: input.targetType,
      target_id: input.targetId,
      target_account_id: target.accountId,
      target_label: target.label,
      reason: input.reason,
      details: input.details,
    })
    .onConflictDoNothing()
    .returning({ id: reports.id })) as { id: string }[];
  if (!created) throw new ApiError(409, "You've already reported this. We're looking into it.");

  await queueEmail({
    dedupeKey: `report:${created.id}`,
    to: env.email.support,
    subject: `New report: ${input.reason.toLowerCase().replace("_", " ")}`,
    heading: "Someone was reported",
    paragraphs: [`${input.targetType}: ${target.label}`, input.details, "Open Reports in the admin dashboard to handle it."],
  });
};

// ---------------------------------------------------------------------------
// Support

export const createSupportRequest = async (
  accountId: string,
  input: { subject: string; message: string },
) => {
  await consumeQuota(
    "support",
    accountId,
    10,
    DAY_SECONDS,
    "You've sent a lot of messages today. We'll get back to you soon.",
  );
  const [created] = (await db
    .insert(support_requests)
    .values({ account_id: accountId, subject: input.subject, message: input.message })
    .returning({ id: support_requests.id })) as { id: string }[];
  await queueEmail({
    dedupeKey: `support:${created!.id}`,
    to: env.email.support,
    subject: `Support: ${input.subject}`,
    heading: input.subject,
    paragraphs: [input.message, "Reply from Support in the admin dashboard."],
  });
};

// ---------------------------------------------------------------------------
// Deleting an account

const unfinished = ["PENDING", "ACTIVE"] as const;

const assertDeletable = async (accountId: string) => {
  const [agency] = await db
    .select({ id: agency_metadata.id })
    .from(agency_metadata)
    .where(eq(agency_metadata.owner_id, accountId))
    .limit(1);
  if (agency) {
    throw new ApiError(
      409,
      `You own a company on CoverPro. Contact ${env.email.support} to close or hand it over first.`,
    );
  }
  const [contract] = await db
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(
        or(eq(contracts.client_id, accountId), eq(contracts.freelancer_id, accountId)),
        inArray(contracts.status, [...unfinished]),
      ),
    )
    .limit(1);
  if (contract) {
    throw new ApiError(409, "You have a contract in progress. Finish or cancel it first.");
  }
  // Escrow that is still open with TradeSafe on either side, whatever the contract says.
  const [escrow] = await db
    .select({ id: tradesafe_transactions.id })
    .from(tradesafe_transactions)
    .leftJoin(contracts, eq(contracts.id, tradesafe_transactions.contract_id))
    .where(
      and(
        or(eq(tradesafe_transactions.client_id, accountId), eq(contracts.freelancer_id, accountId)),
        notInArray(tradesafe_transactions.state, [
          ...CLOSED_STATES,
          "FUNDS_RELEASED",
          // Not paid yet; closing the booking below deals with it.
          "CREATED",
          "ACCEPTED",
          "PAYMENT_FAILED",
        ]),
      ),
    )
    .limit(1);
  if (escrow) {
    throw new ApiError(409, "Money is still moving through escrow. Please try again once it has settled.");
  }
};

/**
 * Removes the person: profile, listings, notifications, identity checks, sign-in. Contracts,
 * payments, reviews and messages stay, because the other side and the law need them, but
 * no longer lead to a name or email.
 */
export const deleteAccount = async (accountId: string) => {
  await assertDeletable(accountId);
  // Refuses (and stops the deletion) if one turns out to be paid.
  await closeBookingsOfAccount(accountId);

  const [account] = (await db
    .select({ email: accounts.email })
    .from(accounts)
    .where(and(eq(accounts.auth_id, accountId), isNull(accounts.deleted_at)))
    .limit(1)) as { email: string }[];
  if (!account) throw new ApiError(404, "Account not found.");

  const images = (await db
    .select({ image: freelancer_portfolios.cover_image })
    .from(freelancer_portfolios)
    .innerJoin(freelancer_metadata, eq(freelancer_metadata.id, freelancer_portfolios.freelancer_id))
    .where(eq(freelancer_metadata.auth_id, accountId))) as { image: { imageId: string } }[];

  const now = new Date();
  await db.transaction(async (transaction) => {
    // Blocks the account first, so nothing new can start while the rest is removed.
    await transaction
      .update(accounts)
      .set({
        email: `deleted-${accountId}@deleted.invalid`,
        tradesafe_token_id: null,
        identityVerified: false,
        suspended_at: now,
        suspended_reason: "Account deleted by its owner",
        deleted_at: now,
        updated_at: now,
      })
      .where(eq(accounts.auth_id, accountId));
    await transaction.delete(freelancer_metadata).where(eq(freelancer_metadata.auth_id, accountId));
    await transaction.delete(client_metadata).where(eq(client_metadata.auth_id, accountId));
    await transaction.delete(service_listings).where(eq(service_listings.freelancer_id, accountId));
    await transaction.delete(notifications).where(eq(notifications.recipient_id, accountId));
    await transaction.delete(identity_verifications).where(eq(identity_verifications.account_id, accountId));
    await transaction.delete(board_tasks).where(eq(board_tasks.account_id, accountId));
    await transaction.delete(agency_members).where(eq(agency_members.freelancer_id, accountId));
    await transaction.delete(agency_invitations).where(eq(agency_invitations.email, account.email));
    await transaction.delete(support_requests).where(eq(support_requests.account_id, accountId));
    await transaction.delete(email_outbox).where(eq(email_outbox.to_email, account.email));
    await transaction
      .update(service_bookings)
      .set({ note: null })
      .where(eq(service_bookings.client_id, accountId));
    // Old job posts nobody was hired for. The rest belong to a contract's history.
    await transaction.delete(job_posts).where(
      and(
        eq(job_posts.client_id, accountId),
        notInArray(job_posts.id, transaction.select({ id: proposals.job_id }).from(proposals)),
      ),
    );
  });

  await forgetAccountAuth(accountId);
  disconnectUser(accountId);
  await queueEmail({
    dedupeKey: `account-deleted:${accountId}`,
    to: account.email,
    subject: "Your CoverPro account was deleted",
    heading: "Your account was deleted",
    paragraphs: [
      "Your profile and personal details were removed. We keep records of contracts and payments for as long as the law requires.",
    ],
  });

  await Promise.allSettled(images.map(({ image }) => imageKit.files.delete(image.imageId)));
  try {
    if (env.clerkSecretKey) {
      await createClerkClient({ secretKey: env.clerkSecretKey }).users.deleteUser(accountId);
    }
  } catch (error) {
    // CoverPro already refuses the account; someone has to remove the sign-in by hand.
    await logger.error({
      message: "Deleted account still exists in Clerk",
      eventName: "account.delete.clerk_failed",
      attributes: {
        "user.id": accountId,
        "error.message": error instanceof Error ? error.message : String(error),
      },
    });
  }
};
