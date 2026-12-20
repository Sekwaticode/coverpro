import { Request, RequestHandler } from "express";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { filesFrom } from "../../utils/uploaded-files.js";
import { requireClientAuth } from "../listings/listings.owner.js";
import { proActor, reasonFrom, uuid } from "./cancellation.controller.js";
import { addStatement, getPartyEntries } from "./dispute-case.service.js";
import { openDispute, withdrawDispute, type DisputeActor } from "./disputes.service.js";

const disputeActor = async (request: Request): Promise<DisputeActor> =>
  request.auth?.role === "client"
    ? { role: "CLIENT", userId: requireClientAuth(request).userId }
    : { role: "PRO", actor: await proActor(request) };

/** POST /contracts/:contractId/disputes { reason } */
export const openDisputeHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await openDispute(
    uuid(request.params.contractId, "Contract"),
    await disputeActor(request),
    reasonFrom(request.body),
  );
  response.status(201).json({ success: true, message: "Dispute opened.", data });
});

/** GET /contracts/:contractId/disputes/:disputeId/entries */
export const getDisputeEntriesHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await getPartyEntries(
    uuid(request.params.contractId, "Contract"),
    uuid(request.params.disputeId, "Dispute"),
    await disputeActor(request),
  );
  response.status(200).json({ success: true, message: "Dispute retrieved.", data });
});

/** POST /contracts/:contractId/disputes/:disputeId/entries { body, files? } */
export const addDisputeStatementHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const body = typeof request.body?.body === "string" ? request.body.body.trim() : "";
    if (body.length < 10 || body.length > 4000) {
      throw new ApiError(400, "Explain your side, or what the files show (10–4000 characters).");
    }
    await addStatement(
      uuid(request.params.contractId, "Contract"),
      uuid(request.params.disputeId, "Dispute"),
      await disputeActor(request),
      { body, files: filesFrom(request.body) },
    );
    response.status(201).json({ success: true, message: "Added to the dispute.", data: null });
  },
);

/** POST /contracts/:contractId/disputes/:disputeId/withdraw */
export const withdrawDisputeHandler: RequestHandler = asyncHandler(async (request, response) => {
  await withdrawDispute(
    uuid(request.params.contractId, "Contract"),
    uuid(request.params.disputeId, "Dispute"),
    await disputeActor(request),
  );
  response.status(200).json({ success: true, message: "Dispute withdrawn.", data: null });
});
