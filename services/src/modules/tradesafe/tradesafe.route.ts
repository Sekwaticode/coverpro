import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { getAgencyAccess } from "../agency/agency.service.js";
import { resolveProOwner } from "../listings/listings.owner.js";
import { tradesafeCallback } from "./tradesafe.controller.js";
import {
  getPayoutDetails,
  hasPayoutDetails,
  parsePayoutDetails,
  savePayoutDetails,
} from "./tradesafe.payouts.js";

export const tradesafeRouter = Router();

tradesafeRouter.post("/callback", tradesafeCallback);

// Pro / agency payout details (agency dashboard adds ?scope=agency).
tradesafeRouter.get(
  "/payout-details",
  isAuthenticated,
  asyncHandler(async (request, response) => {
    const owner = await resolveProOwner(request);
    const userId = request.auth!.userId;
    // Team members can see whether payouts are set up; only the owner sees the details.
    const canManage =
      "freelancerId" in owner || (await getAgencyAccess(userId))?.access === "owner";
    const data = canManage
      ? { ...(await getPayoutDetails(owner, userId)), canManage }
      : {
          configured: await hasPayoutDetails(owner),
          details: null,
          defaults: null,
          banks: [],
          accountTypes: [],
          canManage,
        };
    response.status(200).json({ success: true, message: "Payout details retrieved.", data });
  }),
);

tradesafeRouter.put(
  "/payout-details",
  isAuthenticated,
  asyncHandler(async (request, response) => {
    const owner = await resolveProOwner(request, "owner");
    const updating = await hasPayoutDetails(owner);
    await savePayoutDetails(owner, parsePayoutDetails(request.body ?? {}, updating));
    const data = {
      ...(await getPayoutDetails(owner, request.auth!.userId)),
      canManage: true,
    };
    response.status(200).json({ success: true, message: "Payout details saved.", data });
  }),
);
