/**
 * Thin wrappers over VerifyNow (verifynow.co.za/api-docs, /api-docs/biometrics-v2).
 * Only part of the result format is published, so fields are read defensively and
 * `readOutcome` treats anything that isn't an explicit pass or fail as "needs review".
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/api-error.js";

const BASE_URL = "https://www.verifynow.co.za/api/external";

type Json = Record<string, unknown>;
const asObject = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
const asText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export class VerifyNowError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`VerifyNow request failed with status ${status}${code ? ` (${code})` : ""}.`);
  }
}

const call = async (path: string, body: Json | null, timeoutMs = 20_000): Promise<Json> => {
  if (!env.verifyNow.apiKey) throw new ApiError(503, "Identity verification is not configured.");
  const response = await fetch(`${BASE_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "x-api-key": env.verifyNow.apiKey,
      ...(body
        ? { "Content-Type": "application/json", "Idempotency-Key": randomUUID() }
        : {}),
    },
    body: body ? JSON.stringify({ mode: env.verifyNow.mode, ...body }) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = asObject(await response.json().catch(() => null));
  // Never put the response body in an error: it can hold personal details.
  if (!response.ok || response.status === 202) {
    throw new VerifyNowError(response.status, asText(data.code) || asText(data.error).slice(0, 60));
  }
  return data;
};

/** Home Affairs lookup of a South African ID number. */
export const lookUpSaId = async (idNumber: string) => {
  const data = await call("/verify", { reportType: "said_verification", idNumber });
  const result = asObject(asObject(data.results).said_verification);
  const realTime = asObject(result.realTimeResults);
  const person = asObject(realTime.Verification);
  return {
    valid:
      person.IDValid === true ||
      /^(true|yes|valid)$/i.test(asText(person.IDValid)) ||
      asText(realTime.Status) === "ID Number Valid",
    deceased: /deceased|dead|true|yes/i.test(String(person.DeceasedStatus ?? "")) &&
      !/not|alive|false|no\b/i.test(String(person.DeceasedStatus ?? "")),
    surname: asText(person.Lastname) || asText(person.Surname),
  };
};

/** Checks a photo of a passport or refugee ID and reads the holder's details from it. */
export const checkDocument = async (imageBase64: string, country: string | null) => {
  const data = await call(
    "/id-document-verify",
    {
      bundle: "id_document_verification",
      front_image_base64: imageBase64,
      ...(country ? { issuing_country: country } : {}),
    },
    60_000,
  );
  const result = asObject(asObject(data.results).id_verification);
  return {
    status: asText(result.status),
    documentNumber: asText(result.document_number),
    surname: asText(result.last_name),
    expiresOn: asText(result.expiration_date),
    portrait: asText(result.portrait_image) || null,
  };
};

/** Starts a hosted selfie check. The person finishes it on VerifyNow's own page. */
export const createLivenessSession = async (input: {
  reference: string;
  returnUrl: string | undefined;
  callbackUrl: string | undefined;
  // Compare the selfie with Home Affairs' photo, or with a photo we provide.
  compare: { saId: string } | { imageBase64: string };
}) => {
  const data = await call("/v2/biometrics/liveness/sessions", {
    type: "hybrid",
    reference: input.reference,
    ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
    ...(input.callbackUrl && env.verifyNow.webhookSecret
      ? { callback_url: input.callbackUrl, webhook_secret: env.verifyNow.webhookSecret }
      : {}),
    ...("saId" in input.compare
      ? { verify_id_number: input.compare.saId }
      : { addon: "face_compare", reference_image_base64: input.compare.imageBase64 }),
  });
  const token = asText(data.session_token);
  const captureUrl = asText(data.capture_url);
  // The browser is sent there, so only ever to VerifyNow.
  if (!token || !captureUrl.startsWith("https://www.verifynow.co.za/")) {
    throw new VerifyNowError(502, "unexpected_session");
  }
  return { token, captureUrl };
};

export const getLivenessSession = async (token: string): Promise<Json> => {
  const id = encodeURIComponent(token);
  try {
    return await call(`/v2/biometrics/liveness/sessions/${id}`, null);
  } catch (error) {
    // VerifyNow's reference and guide give different paths for this.
    if (error instanceof VerifyNowError && error.status === 404) {
      return call(`/biometrics/liveness/sessions/${id}`, null);
    }
    throw error;
  }
};

export type Outcome =
  | { status: "PENDING" }
  | { status: "PASSED" }
  | { status: "FAILED"; reason: string }
  | { status: "REVIEW"; reason: string };

const decisionOf = (value: unknown) => asText(asObject(value).decision).toLowerCase();
const isFail = (decision: string) => /^(fail|failed|reject|rejected|declined)$/.test(decision);

/**
 * Passes only when every part explicitly says so. For SA IDs the selfie must match Home
 * Affairs' photo of a valid ID; otherwise it must match the document's photo.
 */
export const readOutcome = (data: Json, documentType: string): Outcome => {
  // Tolerate the result being wrapped, e.g. { success, session: {...} }.
  const session = [data, asObject(data.session), asObject(data.result), asObject(data.data)].find(
    (item) => asText(item.status),
  );
  const status = asText(session?.status).toLowerCase();
  if (!session || status !== "completed") {
    return /^(expired|failed|cancelled|canceled|abandoned)$/.test(status)
      ? { status: "FAILED", reason: "The selfie check wasn't completed. Please try again." }
      : { status: "PENDING" };
  }

  const overall = asText(session.decision).toLowerCase();
  const liveness = decisionOf(session.liveness);
  const homeAffairs = asObject(session.home_affairs);
  const faceVerify = asObject(session.face_verify);
  const faceCompare = asObject(session.face_compare);
  const isSaId = documentType === "SA_ID";
  const face = decisionOf(isSaId ? faceVerify : faceCompare);

  if (isFail(liveness)) {
    return { status: "FAILED", reason: "We couldn't confirm a live person in the selfie. Try again in good light." };
  }
  if (isSaId && homeAffairs.id_valid === false) {
    return { status: "FAILED", reason: "Home Affairs didn't confirm this ID number." };
  }
  if (isFail(face) || (isSaId && faceVerify.match === false)) {
    return { status: "FAILED", reason: "The selfie didn't match the photo on record." };
  }
  if (
    overall === "pass" &&
    liveness === "pass" &&
    face === "pass" &&
    (!isSaId || (faceVerify.match === true && homeAffairs.id_valid === true))
  ) {
    return { status: "PASSED" };
  }
  if (isFail(overall)) {
    return { status: "FAILED", reason: "The identity check didn't pass. Please try again." };
  }
  return {
    status: "REVIEW",
    reason: `Result was inconclusive (overall ${overall || "?"}, liveness ${liveness || "?"}, face ${face || "?"}).`,
  };
};

const MAX_WEBHOOK_AGE_SECONDS = 5 * 60;

export const isValidWebhook = (
  rawBody: Buffer,
  timestamp: string | undefined,
  signature: string | undefined,
) => {
  const secret = env.verifyNow.webhookSecret;
  if (!secret || !timestamp || !signature) return false;
  // Seconds or milliseconds.
  const sentAt = Number(timestamp) > 1e11 ? Number(timestamp) / 1000 : Number(timestamp);
  const seconds = Number.isFinite(sentAt) ? sentAt : Date.parse(timestamp) / 1000;
  if (!(Math.abs(Date.now() / 1000 - seconds) <= MAX_WEBHOOK_AGE_SECONDS)) return false;
  const expected = Buffer.from(
    `v1=${createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest("hex")}`,
  );
  const provided = Buffer.from(signature);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
};
