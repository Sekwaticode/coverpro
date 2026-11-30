/**
 * Identity checks for pros (clients aren't verified: paying into escrow is their proof).
 *   SA ID     - Home Affairs lookup, then a selfie matched with Home Affairs' photo
 *   Passport / refugee ID - the document is checked, then a selfie matched with its photo
 * Document numbers and images are sent to VerifyNow and never stored by CoverPro.
 */
import { createHmac } from "node:crypto";
import { createClerkClient } from "@clerk/backend";
import { and, desc, eq, gt, isNotNull, isNull, lt, ne, or } from "drizzle-orm";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import { accounts, agency_metadata, identity_verifications } from "../../database/schema.js";
import { sendNotification } from "../../events/publisher.js";
import { consumeQuota } from "../../middleware/rate-limit.middleware.js";
import { ApiError } from "../../utils/api-error.js";
import type { ListingOwner } from "../listings/listings.owner.js";
import { isValidSaId } from "../tradesafe/tradesafe.payouts.js";
import {
  checkDocument,
  createLivenessSession,
  getLivenessSession,
  lookUpSaId,
  readOutcome,
  VerifyNowError,
  type Outcome,
} from "./verifynow.api.js";

export const DOCUMENT_TYPES = ["SA_ID", "PASSPORT", "REFUGEE_ID"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
type VerificationRow = typeof identity_verifications.$inferSelect;

const DAY_SECONDS = 24 * 60 * 60;
const MAX_ATTEMPTS_PER_DAY = 4;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
// Unused capture links die after 10 minutes; results are kept for 72 hours.
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;

/** Publishing services and taking work need a verified pro (or agency owner). */
export const requireVerifiedOwner = async (owner: ListingOwner) => {
  if (!env.identityRequired) return;
  const [row] = (await ("agencyId" in owner
    ? db
        .select({ verified: accounts.identityVerified })
        .from(agency_metadata)
        .innerJoin(accounts, eq(accounts.auth_id, agency_metadata.owner_id))
        .where(eq(agency_metadata.id, owner.agencyId))
        .limit(1)
    : db
        .select({ verified: accounts.identityVerified })
        .from(accounts)
        .where(eq(accounts.auth_id, owner.freelancerId))
        .limit(1))) as { verified: boolean | null }[];
  if (row?.verified) return;
  throw new ApiError(
    403,
    "agencyId" in owner
      ? "The company owner must verify their identity first (Settings → Identity verification)."
      : "Please verify your identity first (Settings → Identity verification).",
  );
};

const hashDocument = (type: DocumentType, number: string) => {
  if (!env.verifyNow.hashSecret) {
    throw new ApiError(503, "Identity verification is not configured.");
  }
  const normalized = number.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return createHmac("sha256", env.verifyNow.hashSecret)
    .update(`${type === "SA_ID" ? "SA_ID" : "DOCUMENT"}:${normalized}`)
    .digest("hex");
};

const assertDocumentUnused = async (hash: string, accountId: string) => {
  const [other] = await db
    .select({ id: identity_verifications.id })
    .from(identity_verifications)
    .where(
      and(
        eq(identity_verifications.id_hash, hash),
        eq(identity_verifications.status, "PASSED"),
        ne(identity_verifications.account_id, accountId),
      ),
    )
    .limit(1);
  if (other) {
    throw new ApiError(
      409,
      `This document is already used by another CoverPro account. Contact ${env.email.support} if that isn't you.`,
    );
  }
};

const plain = (value: string) =>
  value.normalize("NFD").replace(/[^\p{L}]/gu, "").toLowerCase();

/** The profile must carry the document's surname. Sandbox names are made up, so skip there. */
const assertSurnameMatches = async (accountId: string, surname: string) => {
  if (env.verifyNow.mode === "sandbox" || !surname) return;
  const user = await createClerkClient({ secretKey: env.clerkSecretKey }).users.getUser(accountId);
  const profile = plain(user.lastName ?? "");
  const document = plain(surname);
  // Either may be one part of a double-barrelled name.
  if (profile && (document.includes(profile) || profile.includes(document))) return;
  throw new ApiError(
    400,
    "The surname on your account doesn't match this document. Update your name to match it, then try again.",
  );
};

export type StartInput = {
  documentType: DocumentType;
  idNumber?: string;
  country?: string | null;
  imageBase64?: string;
};

const providerFailure = async (error: unknown): Promise<never> => {
  if (error instanceof ApiError) throw error;
  await logger.error({
    message: "VerifyNow request failed",
    eventName: "identity.provider.failed",
    attributes: {
      "error.message": error instanceof Error ? error.message : String(error),
      "http.status_code": error instanceof VerifyNowError ? error.status : 0,
    },
  });
  if (error instanceof VerifyNowError && (error.status === 400 || error.status === 422)) {
    throw new ApiError(400, "That document couldn't be read. Check it and try again.");
  }
  throw new ApiError(502, "The identity check isn't available right now. Please try again later.");
};

export const startVerification = async (
  accountId: string,
  input: StartInput,
  returnPath: { dashboard: string | undefined },
) => {
  if (!env.verifyNow.apiKey) throw new ApiError(503, "Identity verification is not configured.");
  const [account] = (await db
    .select({ verified: accounts.identityVerified })
    .from(accounts)
    .where(eq(accounts.auth_id, accountId))
    .limit(1)) as { verified: boolean | null }[];
  if (account?.verified) throw new ApiError(409, "Your identity is already verified.");
  const latest = await getLatest(accountId);
  if (latest?.status === "REVIEW") {
    throw new ApiError(409, "Our team is already reviewing your documents.");
  }

  // Validate everything that's free before the checks that cost money.
  let image = "";
  if (input.documentType === "SA_ID") {
    if (!isValidSaId(input.idNumber ?? "")) {
      throw new ApiError(400, "Enter a valid 13-digit SA ID number.");
    }
    await assertDocumentUnused(hashDocument("SA_ID", input.idNumber!), accountId);
  } else {
    image = (input.imageBase64 ?? "").replace(/^data:image\/(jpeg|png|webp);base64,/, "");
    if (!image || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
      throw new ApiError(400, "Add a JPEG, PNG or WebP photo of your document.");
    }
    if (Buffer.byteLength(image, "base64") > MAX_IMAGE_BYTES) {
      throw new ApiError(413, "The photo must be 3 MB or smaller.");
    }
  }
  await consumeQuota(
    "identity",
    accountId,
    MAX_ATTEMPTS_PER_DAY,
    DAY_SECONDS,
    "You've tried too many times today. Please try again tomorrow, or contact support.",
  );

  const values: typeof identity_verifications.$inferInsert = {
    account_id: accountId,
    document_type: input.documentType,
    consented_at: new Date(),
  };
  let compare: { saId: string } | { imageBase64: string };
  let failure = "";
  try {
    if (input.documentType === "SA_ID") {
      const person = await lookUpSaId(input.idNumber!);
      values.id_hash = hashDocument("SA_ID", input.idNumber!);
      if (!person.valid) failure = "Home Affairs didn't confirm this ID number.";
      else if (person.deceased) failure = "This ID number can't be used.";
      else await assertSurnameMatches(accountId, person.surname);
      compare = { saId: input.idNumber! };
    } else {
      const document = await checkDocument(image, input.country ?? null);
      if (document.documentNumber) {
        values.id_hash = hashDocument(input.documentType, document.documentNumber);
        await assertDocumentUnused(values.id_hash, accountId);
      }
      const expired =
        /^\d{4}-\d{2}-\d{2}/.test(document.expiresOn) && Date.parse(document.expiresOn) < Date.now();
      if (document.status === "Declined") failure = "The document check didn't pass.";
      else if (expired) failure = "This document has expired.";
      else await assertSurnameMatches(accountId, document.surname);

      const concerns = [
        document.status !== "Approved" && `document status “${document.status || "unknown"}”`,
        !document.portrait && "no portrait was found on the document",
        !document.documentNumber && "the document number couldn't be read",
        !document.surname && "the name couldn't be read",
      ].filter(Boolean);
      if (concerns.length) values.review_reason = `Check the document: ${concerns.join(", ")}.`;
      compare = { imageBase64: document.portrait ?? image };
    }
  } catch (error) {
    return providerFailure(error);
  }

  if (failure) {
    await db
      .insert(identity_verifications)
      .values({ ...values, status: "FAILED", failure_reason: failure, completed_at: new Date() });
    throw new ApiError(400, failure);
  }

  const [row] = (await db.insert(identity_verifications).values(values).returning()) as VerificationRow[];
  try {
    const session = await createLivenessSession({
      reference: row!.id,
      returnUrl: returnPath.dashboard?.startsWith("https://")
        ? `${returnPath.dashboard.replace(/\/$/, "")}/settings?section=verification`
        : undefined,
      callbackUrl: env.publicApiUrl
        ? `${env.publicApiUrl}/api/v1/identity/webhook?id=${row!.id}`
        : undefined,
      compare,
    });
    await db
      .update(identity_verifications)
      .set({ session_token: session.token })
      .where(eq(identity_verifications.id, row!.id));
    return { url: session.captureUrl };
  } catch (error) {
    await db.delete(identity_verifications).where(eq(identity_verifications.id, row!.id));
    return providerFailure(error);
  }
};

const getLatest = async (accountId: string): Promise<VerificationRow | undefined> =>
  (
    (await db
      .select()
      .from(identity_verifications)
      .where(eq(identity_verifications.account_id, accountId))
      .orderBy(desc(identity_verifications.created_at))
      .limit(1)) as VerificationRow[]
  )[0];

const isUniqueViolation = (error: unknown): boolean => {
  const code = (error as { code?: string; cause?: { code?: string } } | null) ?? {};
  return code.code === "23505" || code.cause?.code === "23505";
};

/** Records a final outcome once and tells the pro. */
const settle = async (
  row: VerificationRow,
  outcome: Exclude<Outcome, { status: "PENDING" }>,
  reviewedBy?: string,
): Promise<boolean> => {
  const from = reviewedBy ? "REVIEW" : "PENDING";
  try {
    const settled = await db.transaction(async (transaction) => {
      const [updated] = (await transaction
        .update(identity_verifications)
        .set({
          status: outcome.status,
          failure_reason: outcome.status === "FAILED" ? outcome.reason : null,
          ...(outcome.status === "REVIEW"
            ? { review_reason: [row.review_reason, outcome.reason].filter(Boolean).join(" ") }
            : { completed_at: new Date() }),
          ...(reviewedBy ? { reviewed_by: reviewedBy } : {}),
          session_token: null,
        })
        .where(
          and(eq(identity_verifications.id, row.id), eq(identity_verifications.status, from)),
        )
        .returning({ id: identity_verifications.id })) as { id: string }[];
      if (!updated) return false;
      if (outcome.status === "PASSED") {
        await transaction
          .update(accounts)
          .set({ identityVerified: true, updated_at: new Date() })
          .where(and(eq(accounts.auth_id, row.account_id), eq(accounts.role, "FREELANCER")));
      }
      return true;
    });
    if (!settled) return false;
  } catch (error) {
    // The same document passed on another account in the meantime.
    if (outcome.status === "PASSED" && isUniqueViolation(error)) {
      return settle(
        row,
        { status: "FAILED", reason: "This document is already used by another CoverPro account." },
        reviewedBy,
      );
    }
    throw error;
  }

  const notification = {
    PASSED: { title: "Identity verified", message: "You're verified. You can now publish services and accept bookings." },
    FAILED: {
      title: "Identity check not passed",
      message: `${outcome.status === "FAILED" ? outcome.reason : ""} You can try again from your settings.`,
    },
    REVIEW: { title: "Identity check in review", message: "Our team is taking a look and will let you know, usually within 2 working days." },
  }[outcome.status];
  await sendNotification({
    recipientId: row.account_id,
    type: `IDENTITY_${outcome.status}`,
    ...notification,
    link: "/settings?section=verification",
    metadata: { verificationId: row.id },
  });
  if (outcome.status === "REVIEW") {
    await logger.error({
      message: "Identity check needs review",
      eventName: "identity.review.needed",
      attributes: { "coverpro.verification_id": row.id },
    });
  }
  return true;
};

/** Fetches the result from VerifyNow; the only place a pass can come from besides an admin. */
const refresh = async (row: VerificationRow) => {
  if (row.status !== "PENDING") return;
  await db
    .update(identity_verifications)
    .set({ checked_at: new Date() })
    .where(eq(identity_verifications.id, row.id));

  let outcome: Outcome = { status: "PENDING" };
  if (row.session_token) {
    try {
      outcome = readOutcome(await getLivenessSession(row.session_token), row.document_type);
    } catch (error) {
      await logger.warn({
        message: "VerifyNow result lookup failed",
        eventName: "identity.lookup.failed",
        attributes: {
          "coverpro.verification_id": row.id,
          "error.message": error instanceof Error ? error.message : String(error),
        },
      });
    }
  }
  if (outcome.status === "PENDING") {
    if (Date.now() - row.created_at.getTime() < GIVE_UP_AFTER_MS) return;
    outcome = { status: "FAILED", reason: "The selfie check wasn't completed in time." };
  }
  // A clean selfie doesn't settle doubts about the document itself.
  if (outcome.status === "PASSED" && row.review_reason) {
    outcome = { status: "REVIEW", reason: "Selfie check passed." };
  }
  await settle(row, outcome);
};

const RECHECK_MS = 5_000;

export const getVerification = async (accountId: string) => {
  let latest = await getLatest(accountId);
  if (
    latest?.status === "PENDING" &&
    (!latest.checked_at || Date.now() - latest.checked_at.getTime() > RECHECK_MS)
  ) {
    await refresh(latest);
    latest = await getLatest(accountId);
  }
  const [account] = (await db
    .select({ verified: accounts.identityVerified })
    .from(accounts)
    .where(eq(accounts.auth_id, accountId))
    .limit(1)) as { verified: boolean | null }[];
  return {
    required: env.identityRequired,
    verified: account?.verified === true,
    status: latest?.status ?? null,
    failureReason: latest?.failure_reason ?? null,
  };
};

export const refreshVerification = async (id: string) => {
  const [row] = (await db
    .select()
    .from(identity_verifications)
    .where(eq(identity_verifications.id, id))
    .limit(1)) as VerificationRow[];
  if (row) await refresh(row);
};

/** For results whose callback never arrived and whose owner hasn't come back. */
export const refreshPendingVerifications = async () => {
  const rows = (await db
    .select()
    .from(identity_verifications)
    .where(
      and(
        eq(identity_verifications.status, "PENDING"),
        isNotNull(identity_verifications.session_token),
        or(
          isNull(identity_verifications.checked_at),
          lt(identity_verifications.checked_at, new Date(Date.now() - 5 * 60_000)),
        ),
        gt(identity_verifications.created_at, new Date(Date.now() - 2 * GIVE_UP_AFTER_MS)),
      ),
    )
    .limit(50)) as VerificationRow[];
  for (const row of rows) await refresh(row);
};

// ---------------------------------------------------------------------------
// Admin

export const getVerificationsForReview = async (page: { limit: number; offset: number }) => {
  const rows = await db
    .select({
      id: identity_verifications.id,
      accountId: identity_verifications.account_id,
      email: accounts.email,
      documentType: identity_verifications.document_type,
      status: identity_verifications.status,
      reviewReason: identity_verifications.review_reason,
      createdAt: identity_verifications.created_at,
    })
    .from(identity_verifications)
    .innerJoin(accounts, eq(accounts.auth_id, identity_verifications.account_id))
    .where(eq(identity_verifications.status, "REVIEW"))
    .orderBy(identity_verifications.created_at)
    .limit(page.limit + 1)
    .offset(page.offset);
  return { results: rows.slice(0, page.limit), hasMore: rows.length > page.limit };
};

export const reviewVerification = async (
  id: string,
  adminId: string,
  decision: { approve: boolean; note: string },
) => {
  const [row] = (await db
    .select()
    .from(identity_verifications)
    .where(and(eq(identity_verifications.id, id), eq(identity_verifications.status, "REVIEW")))
    .limit(1)) as VerificationRow[];
  if (!row) throw new ApiError(404, "This check is no longer waiting for review.");
  const settled = await settle(
    row,
    decision.approve ? { status: "PASSED" } : { status: "FAILED", reason: decision.note },
    adminId,
  );
  if (!settled) throw new ApiError(409, "This check was already reviewed.");
};
