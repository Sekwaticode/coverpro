import { Router, type Request, type RequestHandler } from "express";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { uuid } from "../contracts/cancellation.controller.js";
import { getVerificationsForReview, reviewVerification } from "../identity/identity.service.js";
import { parsePagination } from "./admin.controller.js";
import { recordAdminAction } from "./admin-auth.service.js";
import {
  getListingsForAdmin,
  getReports,
  getSupportRequests,
  reinstateAccount,
  removeListing,
  replyToSupport,
  resolveReport,
  restoreListing,
  suspendAccount,
} from "./moderation.service.js";

const note = (request: Request, name: string, min = 10) => {
  const value = typeof request.body?.note === "string" ? request.body.note.trim() : "";
  if (value.length < min || value.length > 2000) {
    throw new ApiError(400, `${name} must be ${min}–2000 characters.`);
  }
  return value;
};

const accountId = (request: Request) => {
  const id = request.params.id;
  if (typeof id !== "string" || !/^[\w-]{3,100}$/.test(id)) {
    throw new ApiError(400, "Account is invalid.");
  }
  return id;
};

const list = (load: (page: { limit: number; offset: number }) => Promise<unknown>): RequestHandler =>
  asyncHandler(async (request, response) => {
    const data = await load(parsePagination(request));
    response.status(200).json({ success: true, message: "OK", data });
  });

/** Runs an action and records who did it, to what, and why. */
const act = (
  action: string,
  run: (request: Request) => Promise<{ target: string; note?: string }>,
): RequestHandler =>
  asyncHandler(async (request, response) => {
    const { target, note: why } = await run(request);
    await recordAdminAction({
      admin: request.admin!,
      action,
      target: why ? `${target}: ${why}` : target,
      ip: request.ip,
    });
    response.status(200).json({ success: true, message: "Done.", data: null });
  });

export const moderationRouter = Router();

moderationRouter.get("/listings", list(getListingsForAdmin));
moderationRouter.get("/reports", list(getReports));
moderationRouter.get("/support", list(getSupportRequests));
moderationRouter.get("/verifications", list(getVerificationsForReview));

moderationRouter.post(
  "/accounts/:id/suspend",
  act("ACCOUNT_SUSPENDED", async (request) => {
    const target = accountId(request);
    const why = note(request, "The reason");
    await suspendAccount(target, why);
    return { target, note: why };
  }),
);
moderationRouter.post(
  "/accounts/:id/reinstate",
  act("ACCOUNT_REINSTATED", async (request) => {
    const target = accountId(request);
    await reinstateAccount(target);
    return { target };
  }),
);
moderationRouter.post(
  "/listings/:id/remove",
  act("LISTING_REMOVED", async (request) => {
    const target = uuid(request.params.id, "Listing");
    const why = note(request, "The reason");
    await removeListing(target, why);
    return { target, note: why };
  }),
);
moderationRouter.post(
  "/listings/:id/restore",
  act("LISTING_RESTORED", async (request) => {
    const target = uuid(request.params.id, "Listing");
    await restoreListing(target);
    return { target };
  }),
);
moderationRouter.post(
  "/reports/:id/resolve",
  act("REPORT_RESOLVED", async (request) => {
    const target = uuid(request.params.id, "Report");
    const why = note(request, "The outcome");
    await resolveReport(target, request.admin!.id, why);
    return { target, note: why };
  }),
);
moderationRouter.post(
  "/support/:id/reply",
  act("SUPPORT_REPLIED", async (request) => {
    const target = uuid(request.params.id, "Request");
    await replyToSupport(target, request.admin!.id, note(request, "The reply"));
    return { target };
  }),
);
moderationRouter.post(
  "/verifications/:id/approve",
  act("IDENTITY_APPROVED", async (request) => {
    const target = uuid(request.params.id, "Check");
    const why = note(request, "The note");
    await reviewVerification(target, request.admin!.id, { approve: true, note: why });
    return { target, note: why };
  }),
);
moderationRouter.post(
  "/verifications/:id/reject",
  act("IDENTITY_REJECTED", async (request) => {
    const target = uuid(request.params.id, "Check");
    const why = note(request, "The reason");
    await reviewVerification(target, request.admin!.id, { approve: false, note: why });
    return { target, note: why };
  }),
);
