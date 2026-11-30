/** What CoverPro's team can do to accounts and listings, and the queues they work from. */
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { env } from "../../config/env.js";
import { db } from "../../database/client.js";
import {
  accounts,
  agency_metadata,
  reports,
  service_listings,
  support_requests,
} from "../../database/schema.js";
import { sendNotification } from "../../events/publisher.js";
import { forgetAccountAuth } from "../../middleware/auth.middleware.js";
import { ApiError } from "../../utils/api-error.js";
import { queueEmail } from "../email/email.service.js";
import { disconnectUser } from "../messaging/messaging.socket.js";

type Page = { limit: number; offset: number };

const paged = <T>(rows: T[], page: Page) => ({
  results: rows.slice(0, page.limit),
  hasMore: rows.length > page.limit,
});

// ---------------------------------------------------------------------------
// Accounts

/** Suspending stops someone using CoverPro. Their escrow isn't touched: handle it in Disputes. */
export const suspendAccount = async (accountId: string, reason: string) => {
  const [account] = (await db
    .update(accounts)
    .set({ suspended_at: new Date(), suspended_reason: reason, updated_at: new Date() })
    .where(and(eq(accounts.auth_id, accountId), isNull(accounts.suspended_at)))
    .returning({ email: accounts.email })) as { email: string }[];
  if (!account) throw new ApiError(409, "This account doesn't exist or is already suspended.");
  await forgetAccountAuth(accountId);
  disconnectUser(accountId);
  await queueEmail({
    dedupeKey: `suspended:${accountId}:${Date.now()}`,
    to: account.email,
    subject: "Your CoverPro account was suspended",
    heading: "Your account was suspended",
    paragraphs: [
      `Reason: ${reason}`,
      `You can't use CoverPro for now. Reply to this email or write to ${env.email.support} if you think this is a mistake. Any money in escrow is safe with TradeSafe.`,
    ],
  });
};

export const reinstateAccount = async (accountId: string) => {
  const [account] = (await db
    .update(accounts)
    .set({ suspended_at: null, suspended_reason: null, updated_at: new Date() })
    .where(
      and(
        eq(accounts.auth_id, accountId),
        isNotNull(accounts.suspended_at),
        isNull(accounts.deleted_at),
      ),
    )
    .returning({ email: accounts.email })) as { email: string }[];
  if (!account) throw new ApiError(409, "This account isn't suspended.");
  await forgetAccountAuth(accountId);
  await queueEmail({
    dedupeKey: `reinstated:${accountId}:${Date.now()}`,
    to: account.email,
    subject: "Your CoverPro account is active again",
    heading: "Welcome back",
    paragraphs: ["Your account is no longer suspended. You can sign in again."],
  });
};

// ---------------------------------------------------------------------------
// Listings

export const getListingsForAdmin = async (page: Page) => {
  const rows = await db
    .select({
      id: service_listings.id,
      title: service_listings.title,
      description: service_listings.description,
      category: service_listings.category,
      price: service_listings.price,
      status: service_listings.status,
      removedReason: service_listings.removed_reason,
      agencyName: agency_metadata.name,
      ownerEmail: accounts.email,
      createdAt: service_listings.created_at,
    })
    .from(service_listings)
    .leftJoin(agency_metadata, eq(agency_metadata.id, service_listings.agency_id))
    .leftJoin(
      accounts,
      sql`${accounts.auth_id} = coalesce(${service_listings.freelancer_id}, ${agency_metadata.owner_id})`,
    )
    .orderBy(desc(service_listings.created_at))
    .limit(page.limit + 1)
    .offset(page.offset);
  return paged(
    rows.map((row) => ({ ...row, price: Number(row.price) })),
    page,
  );
};

const notifyOwner = async (
  listing: typeof service_listings.$inferSelect,
  notification: { type: string; title: string; message: string },
) => {
  const base = { ...notification, link: "/services", metadata: { listingId: listing.id } };
  await sendNotification(
    listing.agency_id
      ? { ...base, agencyId: listing.agency_id }
      : { ...base, recipientId: listing.freelancer_id! },
  );
};

export const removeListing = async (id: string, reason: string) => {
  const [listing] = (await db
    .update(service_listings)
    .set({ status: "REMOVED", removed_reason: reason, updated_at: new Date() })
    .where(and(eq(service_listings.id, id), sql`${service_listings.status} <> 'REMOVED'`))
    .returning()) as (typeof service_listings.$inferSelect)[];
  if (!listing) throw new ApiError(404, "This listing doesn't exist or was already removed.");
  await notifyOwner(listing, {
    type: "LISTING_REMOVED",
    title: "Service removed",
    message: `“${listing.title}” was removed by CoverPro. Reason: ${reason}`,
  });
};

/** Comes back paused, so its owner decides when it goes live. */
export const restoreListing = async (id: string) => {
  const [listing] = (await db
    .update(service_listings)
    .set({ status: "PAUSED", removed_reason: null, updated_at: new Date() })
    .where(and(eq(service_listings.id, id), eq(service_listings.status, "REMOVED")))
    .returning()) as (typeof service_listings.$inferSelect)[];
  if (!listing) throw new ApiError(404, "This listing isn't removed.");
  await notifyOwner(listing, {
    type: "LISTING_RESTORED",
    title: "Service restored",
    message: `“${listing.title}” was restored. It is paused until you make it live again.`,
  });
};

// ---------------------------------------------------------------------------
// Reports

export const getReports = async (page: Page) => {
  const rows = await db
    .select({
      id: reports.id,
      status: reports.status,
      targetType: reports.target_type,
      targetId: reports.target_id,
      targetAccountId: reports.target_account_id,
      targetLabel: reports.target_label,
      targetEmail: sql<string | null>`(select target.email from accounts target where target.auth_id = ${reports.target_account_id})`,
      targetSuspended: sql<boolean>`exists (select 1 from accounts target where target.auth_id = ${reports.target_account_id} and target.suspended_at is not null)`,
      reporterEmail: accounts.email,
      reason: reports.reason,
      details: reports.details,
      resolution: reports.resolution,
      createdAt: reports.created_at,
    })
    .from(reports)
    .innerJoin(accounts, eq(accounts.auth_id, reports.reporter_id))
    .orderBy(sql`${reports.status} = 'OPEN' desc`, desc(reports.created_at))
    .limit(page.limit + 1)
    .offset(page.offset);
  return paged(rows, page);
};

export const resolveReport = async (id: string, adminId: string, resolution: string) => {
  const [row] = await db
    .update(reports)
    .set({ status: "RESOLVED", resolution, resolved_by: adminId, resolved_at: new Date() })
    .where(and(eq(reports.id, id), eq(reports.status, "OPEN")))
    .returning({ id: reports.id });
  if (!row) throw new ApiError(404, "This report was already resolved.");
};

// ---------------------------------------------------------------------------
// Support

export const getSupportRequests = async (page: Page) => {
  const rows = await db
    .select({
      id: support_requests.id,
      status: support_requests.status,
      email: accounts.email,
      role: accounts.role,
      subject: support_requests.subject,
      message: support_requests.message,
      reply: support_requests.reply,
      createdAt: support_requests.created_at,
    })
    .from(support_requests)
    .innerJoin(accounts, eq(accounts.auth_id, support_requests.account_id))
    .orderBy(sql`${support_requests.status} = 'OPEN' desc`, desc(support_requests.created_at))
    .limit(page.limit + 1)
    .offset(page.offset);
  return paged(rows, page);
};

export const replyToSupport = async (id: string, adminId: string, reply: string) => {
  const [row] = (await db
    .update(support_requests)
    .set({ status: "RESOLVED", reply, resolved_by: adminId, resolved_at: new Date() })
    .where(and(eq(support_requests.id, id), eq(support_requests.status, "OPEN")))
    .returning()) as (typeof support_requests.$inferSelect)[];
  if (!row) throw new ApiError(404, "This request was already answered.");
  const [account] = (await db
    .select({ email: accounts.email })
    .from(accounts)
    .where(eq(accounts.auth_id, row.account_id))
    .limit(1)) as { email: string }[];
  await queueEmail({
    dedupeKey: `support-reply:${row.id}`,
    to: account!.email,
    subject: `Re: ${row.subject}`,
    heading: "A reply from CoverPro support",
    paragraphs: [reply, `You wrote: ${row.message}`],
  });
};
