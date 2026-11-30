import { RequestHandler } from "express";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { uuid } from "../contracts/cancellation.controller.js";
import { getDisputes, resolveDispute } from "../contracts/disputes.service.js";
import { parsePagination } from "./admin.controller.js";
import { recordAdminAction } from "./admin-auth.service.js";

export const getDisputesHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await getDisputes(parsePagination(request));
  response.status(200).json({ success: true, message: "Disputes retrieved.", data });
});

/** POST /admin/disputes/:id/resolve { resolution, cancelContract } */
export const resolveDisputeHandler: RequestHandler = asyncHandler(async (request, response) => {
  const id = uuid(request.params.id, "Dispute");
  const resolution =
    typeof request.body?.resolution === "string" ? request.body.resolution.trim() : "";
  if (resolution.length < 10 || resolution.length > 1000) {
    throw new ApiError(400, "Explain the outcome to both sides (10–1000 characters).");
  }
  const cancelContract = request.body?.cancelContract === true;
  await resolveDispute(id, request.admin!.id, { resolution, cancelContract });
  await recordAdminAction({
    admin: request.admin!,
    action: cancelContract ? "DISPUTE_RESOLVED_CONTRACT_CANCELLED" : "DISPUTE_RESOLVED",
    target: `${id}: ${resolution}`,
    ip: request.ip,
  });
  response.status(200).json({ success: true, message: "Dispute resolved.", data: null });
});
