import { RequestHandler } from "express";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { getAgencyIdForMember } from "../agency/agency.service.js";
import { requireFreelancer } from "../freelancer/freelancer.controller.js";
import { requireClientAuth } from "../listings/listings.owner.js";
import {
  cancelContractAsPro,
  requestCancellation,
  respondToCancellation,
  withdrawCancellation,
  type ProActor,
} from "./cancellation.service.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuid = (value: unknown, label: string) => {
  if (typeof value !== "string" || !UUID.test(value)) throw new ApiError(400, `${label} is invalid.`);
  return value;
};

const reasonFrom = (body: unknown) => {
  const reason =
    typeof (body as { reason?: unknown })?.reason === "string"
      ? (body as { reason: string }).reason.trim()
      : "";
  if (reason.length < 10) throw new ApiError(400, "Please give a reason (at least 10 characters).");
  return reason.slice(0, 1000);
};

const optionalNote = (body: unknown) => {
  const note = (body as { note?: unknown })?.note;
  return typeof note === "string" && note.trim() ? note.trim().slice(0, 1000) : null;
};

/** The pro side acting: the freelancer, or (with ?scope=agency) their agency. */
const proActor = async (request: Parameters<RequestHandler>[0]): Promise<ProActor> => {
  const auth = requireFreelancer(request);
  if (request.query.scope !== "agency") return { userId: auth.userId };
  const agencyId = await getAgencyIdForMember(auth.userId);
  if (!agencyId) throw new ApiError(404, "No agency workspace was found for this account.");
  return { userId: auth.userId, agencyId };
};

/** POST /contracts/:contractId/cancel (pro) { reason } */
export const cancelContractHandler: RequestHandler = asyncHandler(async (request, response) => {
  const result = await cancelContractAsPro(
    uuid(request.params.contractId, "Contract"),
    await proActor(request),
    reasonFrom(request.body),
  );
  response.status(200).json({ success: true, message: "Contract cancelled.", data: result });
});

/** POST /contracts/:contractId/cancellation-requests (client) { reason } */
export const requestCancellationHandler: RequestHandler = asyncHandler(async (request, response) => {
  const auth = requireClientAuth(request);
  const result = await requestCancellation(
    uuid(request.params.contractId, "Contract"),
    auth.userId,
    reasonFrom(request.body),
  );
  response.status(201).json({ success: true, message: "Cancellation requested.", data: result });
});

/** POST /contracts/:contractId/cancellation-requests/:requestId/{accept|decline} (pro) { note? } */
const respond = (accept: boolean): RequestHandler =>
  asyncHandler(async (request, response) => {
    const result = await respondToCancellation(
      uuid(request.params.contractId, "Contract"),
      uuid(request.params.requestId, "Cancellation request"),
      await proActor(request),
      accept,
      optionalNote(request.body),
    );
    response.status(200).json({
      success: true,
      message: accept ? "Contract cancelled." : "Cancellation declined.",
      data: result,
    });
  });

export const acceptCancellationHandler = respond(true);
export const declineCancellationHandler = respond(false);

/** POST /contracts/:contractId/cancellation-requests/:requestId/withdraw (client) */
export const withdrawCancellationHandler: RequestHandler = asyncHandler(async (request, response) => {
  const auth = requireClientAuth(request);
  await withdrawCancellation(
    uuid(request.params.contractId, "Contract"),
    uuid(request.params.requestId, "Cancellation request"),
    auth.userId,
  );
  response.status(200).json({ success: true, message: "Cancellation request withdrawn.", data: null });
});
