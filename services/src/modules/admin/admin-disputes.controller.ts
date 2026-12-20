import { RequestHandler } from "express";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { uuid } from "../contracts/cancellation.controller.js";
import {
  addAdminEntry,
  getDisputeCase,
  getDisputeMessages,
  type RequestedFrom,
} from "../contracts/dispute-case.service.js";
import { getDisputes, resolveDispute } from "../contracts/disputes.service.js";
import { parsePagination } from "./admin.controller.js";
import { recordAdminAction } from "./admin-auth.service.js";

export const getDisputesHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await getDisputes(parsePagination(request));
  response.status(200).json({ success: true, message: "Disputes retrieved.", data });
});

/** GET /admin/disputes/:id: agreement, payments, submitted work and evidence. */
export const getDisputeCaseHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await getDisputeCase(uuid(request.params.id, "Dispute"));
  response.status(200).json({ success: true, message: "Dispute retrieved.", data });
});

/** GET /admin/disputes/:id/messages?cursor: the contract's chat, newest page first. */
export const getDisputeMessagesHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await getDisputeMessages(
    uuid(request.params.id, "Dispute"),
    typeof request.query.cursor === "string" ? request.query.cursor : undefined,
  );
  response.status(200).json({ success: true, message: "Messages retrieved.", data });
});

const REQUESTED_FROM: unknown[] = ["CLIENT", "PRO", "BOTH"];

/** POST /admin/disputes/:id/entries { kind: "REQUEST" | "NOTE", requestedFrom?, body } */
export const addDisputeEntryHandler: RequestHandler = asyncHandler(async (request, response) => {
  const id = uuid(request.params.id, "Dispute");
  const { kind, requestedFrom } = (request.body ?? {}) as Record<string, unknown>;
  const body = typeof request.body?.body === "string" ? request.body.body.trim() : "";
  if (body.length < 3 || body.length > 2000) {
    throw new ApiError(400, "Write something (3–2000 characters).");
  }
  if (kind !== "NOTE" && !(kind === "REQUEST" && REQUESTED_FROM.includes(requestedFrom))) {
    throw new ApiError(400, "Choose who to ask, or save it as a private note.");
  }
  await addAdminEntry(
    id,
    request.admin!.id,
    kind === "NOTE" ? { kind, body } : { kind: "REQUEST", requestedFrom: requestedFrom as RequestedFrom, body },
  );
  await recordAdminAction({
    admin: request.admin!,
    action: kind === "NOTE" ? "DISPUTE_NOTE_ADDED" : "DISPUTE_INFO_REQUESTED",
    target: id,
    ip: request.ip,
  });
  response.status(201).json({
    success: true,
    message: kind === "NOTE" ? "Note saved." : "Request sent.",
    data: null,
  });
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
