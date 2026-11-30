import { Router, type RequestHandler } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { uuid } from "../contracts/cancellation.controller.js";
import {
  createReport,
  createSupportRequest,
  deleteAccount,
  REPORT_REASONS,
  REPORT_TARGETS,
  type ReportReason,
  type ReportTarget,
} from "./account.service.js";

const text = (value: unknown, name: string, min: number, max: number) => {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length < min || result.length > max) {
    throw new ApiError(400, `${name} must be ${min}–${max} characters.`);
  }
  return result;
};

/** POST /account/reports { targetType, targetId, reason, details } */
const reportHandler: RequestHandler = asyncHandler(async (request, response) => {
  const body = (request.body ?? {}) as Record<string, unknown>;
  if (!REPORT_TARGETS.includes(body.targetType as ReportTarget)) {
    throw new ApiError(400, "What you're reporting isn't valid.");
  }
  if (!REPORT_REASONS.includes(body.reason as ReportReason)) {
    throw new ApiError(400, "Choose a reason.");
  }
  await createReport(request.auth!.userId, {
    targetType: body.targetType as ReportTarget,
    targetId: uuid(body.targetId, "Report"),
    reason: body.reason as ReportReason,
    details: text(body.details, "Details", 10, 2000),
  });
  response.status(201).json({ success: true, message: "Report sent.", data: null });
});

/** POST /account/support { subject, message } */
const supportHandler: RequestHandler = asyncHandler(async (request, response) => {
  await createSupportRequest(request.auth!.userId, {
    subject: text(request.body?.subject, "Subject", 3, 120),
    message: text(request.body?.message, "Message", 10, 4000),
  });
  response.status(201).json({ success: true, message: "Message sent.", data: null });
});

/** POST /account/delete { confirm: "DELETE" } */
const deleteHandler: RequestHandler = asyncHandler(async (request, response) => {
  if (request.body?.confirm !== "DELETE") {
    throw new ApiError(400, "Type DELETE to confirm.");
  }
  const { userId } = request.auth!;
  await deleteAccount(userId);
  await request.logger.info({
    message: "Account deleted",
    eventName: "user.deleted",
    attributes: { "user.id": userId },
  });
  response.status(200).json({ success: true, message: "Account deleted.", data: null });
});

export const accountRouter = Router();
accountRouter.post("/reports", isAuthenticated, reportHandler);
accountRouter.post("/support", isAuthenticated, supportHandler);
accountRouter.post("/delete", isAuthenticated, deleteHandler);
