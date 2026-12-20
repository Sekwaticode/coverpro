/** Which notifications are also emailed, to whom, and where the button goes. */
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { AUTO_APPROVE_AFTER_DAYS } from "../../config/constants.js";
import { env } from "../../config/env.js";
import { db } from "../../database/client.js";
import {
  accounts,
  agency_members,
  agency_metadata,
  conversation_participants,
  conversations,
} from "../../database/schema.js";
import type { NotificationEvent } from "../../events/subjects.js";
import { queueEmail } from "./email.service.js";

/** Things people must not miss: bookings, money, deadlines and account changes. */
const EMAILED_TYPES = new Set([
  "AGENCY_INVITATION",
  "BOOKING_ACCEPTED",
  "BOOKING_CANCELLED",
  "BOOKING_DECLINED",
  "BOOKING_REQUESTED",
  "CONTRACT_CANCELLATION_DECLINED",
  "CONTRACT_CANCELLATION_REQUESTED",
  "CONTRACT_CANCELLATION_WITHDRAWN",
  "CONTRACT_CANCELLED",
  "CONTRACT_COMPLETED",
  "CONTRACT_DISPUTE_INFO_REQUESTED",
  "CONTRACT_DISPUTE_OPENED",
  "CONTRACT_DISPUTE_RESOLVED",
  "CONTRACT_DISPUTE_STATEMENT",
  "CONTRACT_DISPUTE_WITHDRAWN",
  "CONTRACT_REFUND_CASE_OPENED",
  "CONTRACT_STARTED",
  "ESCROW_DISPUTED",
  "ESCROW_REFUNDED",
  "IDENTITY_FAILED",
  "IDENTITY_PASSED",
  "IDENTITY_REVIEW",
  "LISTING_REMOVED",
  "LISTING_RESTORED",
  "MILESTONE_APPROVED",
  "MILESTONE_AUTO_APPROVE_SOON",
  "MILESTONE_CHANGES_REQUESTED",
  "MILESTONE_FUNDED",
  "MILESTONE_SUBMITTED",
  "PAYMENT_RELEASED",
]);

const EXTRA: Record<string, string> = {
  MILESTONE_SUBMITTED: `Please review it. If you don't respond within ${AUTO_APPROVE_AFTER_DAYS} days, it is approved automatically and the payment is released.`,
};

type Recipient = { email: string; dashboard: string | undefined; id: string };

const personRecipients = async (ids: string[]) => {
  const rows = ids.length
    ? ((await db
        .select({ id: accounts.auth_id, email: accounts.email, role: accounts.role })
        .from(accounts)
        .where(and(inArray(accounts.auth_id, ids), isNull(accounts.suspended_at)))) as {
        id: string;
        email: string;
        role: string;
      }[])
    : [];
  return new Map<string, Recipient>(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        email: row.email,
        dashboard: row.role === "CLIENT" ? env.clientDashboard : env.freelancerDashboard,
      },
    ]),
  );
};

/** An agency's mail goes to its owner and business managers. */
const agencyRecipients = async (agencyIds: string[]) => {
  const rows = agencyIds.length
    ? ((await db
        .select({
          agencyId: agency_members.agency_id,
          id: accounts.auth_id,
          email: accounts.email,
        })
        .from(agency_members)
        .innerJoin(agency_metadata, eq(agency_metadata.id, agency_members.agency_id))
        .innerJoin(accounts, eq(accounts.auth_id, agency_members.freelancer_id))
        .where(
          and(
            inArray(agency_members.agency_id, agencyIds),
            isNull(accounts.suspended_at),
            or(
              eq(agency_metadata.owner_id, agency_members.freelancer_id),
              eq(agency_members.role, "Business manager"),
            ),
          ),
        )) as { agencyId: string; id: string; email: string }[])
    : [];
  const result = new Map<string, Recipient[]>();
  for (const row of rows) {
    result.set(row.agencyId, [
      ...(result.get(row.agencyId) ?? []),
      { id: row.id, email: row.email, dashboard: env.agencyDashboard },
    ]);
  }
  return result;
};

const linkTo = (dashboard: string | undefined, path: string | undefined) =>
  dashboard && path?.startsWith("/")
    ? { label: "Open in CoverPro", url: `${dashboard.replace(/\/$/, "")}${path}` }
    : undefined;

export const queueNotificationEmails = async (events: NotificationEvent[]) => {
  const emailed = events.filter((event) => EMAILED_TYPES.has(event.type));
  if (!emailed.length) return;

  const people = await personRecipients([
    ...new Set(emailed.flatMap((event) => (event.recipientId ? [event.recipientId] : []))),
  ]);
  const agencies = await agencyRecipients([
    ...new Set(emailed.flatMap((event) => (event.agencyId ? [event.agencyId] : []))),
  ]);

  for (const event of emailed) {
    const person = event.recipientId ? people.get(event.recipientId) : undefined;
    const recipients = event.agencyId ? (agencies.get(event.agencyId) ?? []) : person ? [person] : [];
    for (const recipient of recipients) {
      await queueEmail({
        dedupeKey: `notification:${event.eventId}:${recipient.id}`,
        to: recipient.email,
        subject: event.title,
        heading: event.title,
        paragraphs: [event.message, ...(EXTRA[event.type] ? [EXTRA[event.type]!] : [])],
        button: linkTo(recipient.dashboard, event.link),
      });
    }
  }
};

// ---------------------------------------------------------------------------
// Unread chat messages: one email once they've waited a while, then none until the
// person has been back to read the chat.

const UNREAD_AFTER_MS = 10 * 60 * 1000;
const UNREAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const queueUnreadMessageEmails = async () => {
  const now = Date.now();
  const waiting = (await db
    .select({
      participantId: conversation_participants.id,
      conversationId: conversation_participants.conversation_id,
      accountId: conversation_participants.account_id,
      agencyId: conversation_participants.agency_id,
      unread: conversation_participants.unread_count,
    })
    .from(conversation_participants)
    .innerJoin(conversations, eq(conversations.id, conversation_participants.conversation_id))
    .where(
      and(
        gt(conversation_participants.unread_count, 0),
        lt(conversations.last_message_at, new Date(now - UNREAD_AFTER_MS)),
        gt(conversations.last_message_at, new Date(now - UNREAD_MAX_AGE_MS)),
        or(
          isNull(conversation_participants.unread_emailed_at),
          sql`${conversation_participants.unread_emailed_at} < ${conversation_participants.last_read_at}`,
        ),
      ),
    )
    .limit(100)) as {
    participantId: string;
    conversationId: string;
    accountId: string | null;
    agencyId: string | null;
    unread: number;
  }[];
  if (!waiting.length) return 0;

  const people = await personRecipients(waiting.flatMap((row) => row.accountId ?? []));
  const agencies = await agencyRecipients(waiting.flatMap((row) => row.agencyId ?? []));

  for (const row of waiting) {
    const person = row.accountId ? people.get(row.accountId) : undefined;
    const recipients = row.agencyId ? (agencies.get(row.agencyId) ?? []) : person ? [person] : [];
    const count = row.unread === 1 ? "an unread message" : `${row.unread} unread messages`;
    for (const recipient of recipients) {
      await queueEmail({
        // The day keeps this unique per waiting spell without a second lookup.
        dedupeKey: `unread:${row.participantId}:${recipient.id}:${Math.floor(now / UNREAD_AFTER_MS)}`,
        to: recipient.email,
        subject: "You have unread messages on CoverPro",
        heading: "Someone is waiting for your reply",
        paragraphs: [`You have ${count} in a CoverPro chat.`],
        button: linkTo(recipient.dashboard, `/messages?conversationId=${row.conversationId}`),
      });
    }
    await db
      .update(conversation_participants)
      .set({ unread_emailed_at: new Date(now) })
      .where(eq(conversation_participants.id, row.participantId));
  }
  return waiting.length;
};
