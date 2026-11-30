import { RequestHandler } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { env } from "../../config/env.js";
import { getBearerToken } from "../../middleware/auth.middleware.js";
import { verifyAdminSession } from "./admin-auth.service.js";

export const requireAdminSession: RequestHandler = asyncHandler(
  async (request, _response, next) => {
    if (!env.adminSessionSecret) {
      throw new ApiError(503, "Admin authentication is not configured.");
    }

    const admin = await verifyAdminSession(
      getBearerToken(request.headers.authorization) ?? undefined,
      env.adminSessionSecret,
    );
    if (!admin) {
      await request.logger.warn({
        message: "Admin session rejected",
        eventName: "security.authorization.rejected",
        attributes: {
          "http.route": request.path,
          "client.address": request.ip ?? "unknown",
        },
      });
      throw new ApiError(401, "Admin session is missing or expired.");
    }

    request.admin = admin;
    next();
  },
);
