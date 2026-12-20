import { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { clearLoginAttempts, reserveLoginAttempt } from "../../middleware/rate-limit.middleware.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { parsePagination } from "./admin.controller.js";
import {
  createAdminSession,
  getAuditLog,
  recordAdminAction,
  verifyAdminPassword,
} from "./admin-auth.service.js";

/** POST /admin/auth/login { email, password } -> { token, maxAgeSeconds } */
export const loginAdminHandler: RequestHandler = asyncHandler(async (request, response) => {
  if (!env.adminSessionSecret) {
    throw new ApiError(503, "Admin authentication is not configured.");
  }
  const email =
    typeof request.body?.email === "string"
      ? request.body.email.trim().toLowerCase().slice(0, 254)
      : "";
  const password =
    typeof request.body?.password === "string" ? request.body.password.slice(0, 200) : "";
  if (!email || !password) throw new ApiError(400, "Enter your email and password.");

  const ip = request.ip ?? "unknown";
  const emailLimit = { scope: "admin-login", id: email, max: 5 };
  // The dashboard's server makes this call, so the IP limit covers all admins together.
  await reserveLoginAttempt([emailLimit, { scope: "admin-login-ip", id: ip, max: 50 }], response);

  const admin = await verifyAdminPassword(email, password);
  if (!admin) {
    await recordAdminAction({ admin: { id: null, email }, action: "LOGIN_FAILED", ip });
    await request.logger.warn({
      message: "Admin sign-in failed",
      eventName: "auth.login.failed",
      attributes: {
        "auth.method": "password",
        "auth.failure_kind": "invalid_credentials",
        "client.address": ip,
      },
    });
    throw new ApiError(401, "Incorrect email or password.");
  }

  await clearLoginAttempts([emailLimit]);
  await recordAdminAction({ admin, action: "LOGIN", ip });
  await request.logger.info({
    message: "Admin signed in",
    eventName: "auth.login.succeeded",
    attributes: { "auth.method": "password", "client.address": ip, "user.id": admin.id },
  });
  response.status(200).json({
    success: true,
    message: "Signed in.",
    data: createAdminSession(admin, env.adminSessionSecret),
  });
});

// Reads worth a record: personal details, private chats, and raw Redis values.
const AUDITED_READS = /^\/(accounts|disputes\/.+|system\/redis\/keys\/.+|audit-log)$/;

/** Records every change made through the admin API, and sensitive reads. */
export const auditAdminRequests: RequestHandler = asyncHandler(async (request, _response, next) => {
  if (request.method !== "GET" || AUDITED_READS.test(request.path)) {
    await recordAdminAction({
      admin: request.admin!,
      action: request.method,
      target: request.path,
      ip: request.ip,
    });
  }
  next();
});

export const getAuditLogHandler: RequestHandler = asyncHandler(async (request, response) => {
  const data = await getAuditLog(parsePagination(request));
  response.status(200).json({ success: true, message: "Audit log retrieved.", data });
});
