/**
 * Email goes through an outbox: callers queue a row (cheap, never fails because the
 * provider is down) and the cron sends it through Resend, retrying until accepted.
 */
import { and, eq, inArray, lt, lte } from "drizzle-orm";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import { email_outbox } from "../../database/schema.js";

export type EmailInput = {
  /** Queueing the same key twice sends one email. */
  dedupeKey: string;
  to: string;
  subject: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; url: string };
};

const MAX_ATTEMPTS = 8;
const BATCH = 20;
const CLAIM_MS = 2 * 60 * 1000;
const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );

/** Header injection can't happen over Resend's JSON API, but newlines look broken. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, 200);

const renderHtml = (email: EmailInput) => `<!doctype html>
<html lang="en"><body style="margin:0;background:#faf3ee;padding:24px;font-family:Arial,sans-serif;color:#272624">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<p style="margin:0 0 20px;font-size:18px;font-weight:bold">Cover<span style="color:#ee6c2b">Pro</span></p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(email.heading)}</h1>
${email.paragraphs.map((text) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6">${escapeHtml(text).replace(/\n/g, "<br>")}</p>`).join("\n")}
${email.button ? `<p style="margin:20px 0 0"><a href="${escapeHtml(email.button.url)}" style="display:inline-block;background:#272624;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:bold">${escapeHtml(email.button.label)}</a></p>` : ""}
</div>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;color:#77736f">You're receiving this because of activity on your CoverPro account. Questions? ${escapeHtml(env.email.support)}</p>
</body></html>`;

const renderText = (email: EmailInput) =>
  [
    email.heading,
    ...email.paragraphs,
    ...(email.button ? [`${email.button.label}: ${email.button.url}`] : []),
    `Questions? ${env.email.support}`,
  ].join("\n\n");

export const queueEmail = async (email: EmailInput) => {
  await db
    .insert(email_outbox)
    .values({
      dedupe_key: email.dedupeKey,
      to_email: email.to,
      subject: oneLine(email.subject),
      html: renderHtml(email),
      text: renderText(email),
    })
    .onConflictDoNothing({ target: email_outbox.dedupe_key });
};

/** The provider will never accept this email, so retrying is pointless. */
class RejectedEmailError extends Error {}

const deliver = async (row: typeof email_outbox.$inferSelect) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.email.resendApiKey}`,
      "Content-Type": "application/json",
      // Resend ignores a repeat of the same key, so a retry can't send twice.
      "Idempotency-Key": row.id,
    },
    body: JSON.stringify({
      from: env.email.from,
      to: [row.to_email],
      reply_to: env.email.support,
      subject: row.subject,
      html: row.html,
      text: row.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return;
  const message = `Resend ${response.status}: ${(await response.text()).slice(0, 300)}`;
  // Bad address or content. Auth, rate limit and server errors can clear up.
  if (response.status === 400 || response.status === 422) throw new RejectedEmailError(message);
  throw new Error(message);
};

export const sendQueuedEmails = async () => {
  const now = Date.now();
  if (!env.email.resendApiKey || !env.email.from) {
    // Development without Resend: show what would have been sent.
    const skipped = (await db
      .update(email_outbox)
      .set({ status: "FAILED", last_error: "Email is not configured." })
      .where(eq(email_outbox.status, "PENDING"))
      .returning({ to: email_outbox.to_email, subject: email_outbox.subject })) as {
      to: string;
      subject: string;
    }[];
    skipped.forEach((email) => console.log(`[email] Not configured: “${email.subject}”`));
    return { sent: 0, failed: skipped.length };
  }

  // Claim a batch, so a second server (or a slow run) doesn't pick the same rows.
  const rows = (await db.transaction(async (transaction) => {
    const due = (await transaction
      .select({ id: email_outbox.id })
      .from(email_outbox)
      .where(
        and(eq(email_outbox.status, "PENDING"), lte(email_outbox.next_attempt_at, new Date(now))),
      )
      .orderBy(email_outbox.next_attempt_at)
      .limit(BATCH)
      .for("update", { skipLocked: true })) as { id: string }[];
    if (!due.length) return [];
    return transaction
      .update(email_outbox)
      .set({ next_attempt_at: new Date(now + CLAIM_MS) })
      .where(
        inArray(
          email_outbox.id,
          due.map((row) => row.id),
        ),
      )
      .returning();
  })) as (typeof email_outbox.$inferSelect)[];

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await deliver(row);
      sent += 1;
      await db
        .update(email_outbox)
        .set({ status: "SENT", sent_at: new Date(), attempts: row.attempts + 1, last_error: null })
        .where(eq(email_outbox.id, row.id));
    } catch (error) {
      failed += 1;
      const attempts = row.attempts + 1;
      const givenUp = error instanceof RejectedEmailError || attempts >= MAX_ATTEMPTS;
      const message = error instanceof Error ? error.message : String(error);
      await db
        .update(email_outbox)
        .set({
          status: givenUp ? "FAILED" : "PENDING",
          attempts,
          last_error: message,
          // 1, 2, 4, 8 ... minutes.
          next_attempt_at: new Date(Date.now() + 60_000 * 2 ** (attempts - 1)),
        })
        .where(eq(email_outbox.id, row.id));
      await logger[givenUp ? "error" : "warn"]({
        message: givenUp ? "Email could not be sent" : "Email will be retried",
        eventName: givenUp ? "email.failed" : "email.retry",
        attributes: { "email.id": row.id, "email.attempts": attempts, "error.message": message },
      });
    }
  }
  return { sent, failed };
};

/** Emails hold personal details, so they aren't kept for long. */
export const purgeOldEmails = async () => {
  await db
    .delete(email_outbox)
    .where(
      and(
        inArray(email_outbox.status, ["SENT", "FAILED"]),
        lt(email_outbox.created_at, new Date(Date.now() - KEEP_MS)),
      ),
    );
};
