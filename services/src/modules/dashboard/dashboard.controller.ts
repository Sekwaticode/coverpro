import type { RequestHandler } from "express";
import type { ApiResponse } from "../../types/common.types.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireClientAuth, resolveProOwner } from "../listings/listings.owner.js";
import { getDashboard, type DashboardData } from "./dashboard.service.js";

export const getClientDashboardHandler: RequestHandler = asyncHandler(async (request, response) => {
  const { userId } = requireClientAuth(request);
  const body: ApiResponse<DashboardData> = {
    success: true,
    message: "Dashboard retrieved.",
    data: await getDashboard({ role: "client", clientId: userId }),
  };
  response.status(200).json(body);
});

/** The agency dashboard adds `scope=agency` to see the company's figures. */
export const getProDashboardHandler: RequestHandler = asyncHandler(async (request, response) => {
  const owner = await resolveProOwner(request);
  const body: ApiResponse<DashboardData> = {
    success: true,
    message: "Dashboard retrieved.",
    data: await getDashboard(
      "agencyId" in owner
        ? { role: "agency", agencyId: owner.agencyId }
        : { role: "pro", freelancerId: owner.freelancerId },
    ),
  };
  response.status(200).json(body);
});
