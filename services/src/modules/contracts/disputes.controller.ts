import { Request, RequestHandler } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireClientAuth } from "../listings/listings.owner.js";
import { proActor, reasonFrom, uuid } from "./cancellation.controller.js";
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

/** POST /contracts/:contractId/disputes/:disputeId/withdraw */
export const withdrawDisputeHandler: RequestHandler = asyncHandler(async (request, response) => {
  await withdrawDispute(
    uuid(request.params.contractId, "Contract"),
    uuid(request.params.disputeId, "Dispute"),
    await disputeActor(request),
  );
  response.status(200).json({ success: true, message: "Dispute withdrawn.", data: null });
});
