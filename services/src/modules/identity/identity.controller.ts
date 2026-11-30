import { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireFreelancer } from "../freelancer/freelancer.controller.js";
import {
  DOCUMENT_TYPES,
  getVerification,
  refreshVerification,
  startVerification,
  type DocumentType,
} from "./identity.service.js";
import { isValidWebhook } from "./verifynow.api.js";

/** POST /identity/verifications { documentType, idNumber? | imageBase64 + country?, consent } */
export const startVerificationHandler: RequestHandler = asyncHandler(async (request, response) => {
  const auth = requireFreelancer(request);
  const body = (request.body ?? {}) as Record<string, unknown>;
  if (!DOCUMENT_TYPES.includes(body.documentType as DocumentType)) {
    throw new ApiError(400, "Choose the document you want to use.");
  }
  if (body.consent !== true) {
    throw new ApiError(400, "Please agree to the identity check first.");
  }
  const country = typeof body.country === "string" ? body.country.trim().toUpperCase() : "";
  if (country && !/^[A-Z]{3}$/.test(country)) {
    throw new ApiError(400, "Choose the country that issued the document.");
  }
  const data = await startVerification(
    auth.userId,
    {
      documentType: body.documentType as DocumentType,
      idNumber: typeof body.idNumber === "string" ? body.idNumber.replace(/\s/g, "") : undefined,
      imageBase64: typeof body.imageBase64 === "string" ? body.imageBase64 : undefined,
      country: country || null,
    },
    { dashboard: request.query.scope === "agency" ? env.agencyDashboard : env.freelancerDashboard },
  );
  response.status(200).json({ success: true, message: "Identity check started.", data });
});

/** GET /identity/verification */
export const getVerificationHandler: RequestHandler = asyncHandler(async (request, response) => {
  const auth = requireFreelancer(request);
  const data = await getVerification(auth.userId);
  response.status(200).json({ success: true, message: "Identity status retrieved.", data });
});

/** The callback only says "look again": the result is always fetched from VerifyNow. */
export const identityWebhook: RequestHandler = asyncHandler(async (request, response) => {
  const header = (name: string) => {
    const value = request.headers[name];
    return typeof value === "string" ? value : undefined;
  };
  if (
    !Buffer.isBuffer(request.body) ||
    !isValidWebhook(
      request.body,
      header("x-verifynow-timestamp"),
      header("x-verifynow-signature"),
    )
  ) {
    await request.logger.warn({
      message: "Webhook signature rejected",
      eventName: "webhook.inbound.rejected",
      attributes: { "webhook.source": "verifynow", "webhook.reject_reason": "invalid_signature" },
    });
    throw new ApiError(401, "Invalid VerifyNow webhook.");
  }
  const id = request.query.id;
  if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) await refreshVerification(id);
  response.status(200).json({ received: true });
});
