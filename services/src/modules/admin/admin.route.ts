import { Router } from "express";
import {
  getAccountsHandler,
  getContractsHandler,
  getDashboardHandler,
  getOverviewActivityHandler,
  getProfitsHandler,
  getRedisKeyHandler,
  getSystemHealthHandler,
  getTransactionsHandler,
  scanRedisKeysHandler,
  streamLogsHandler,
} from "./admin.controller.js";
import { auditAdminRequests, getAuditLogHandler, loginAdminHandler } from "./admin-auth.controller.js";
import {
  addDisputeEntryHandler,
  getDisputeCaseHandler,
  getDisputeMessagesHandler,
  getDisputesHandler,
  resolveDisputeHandler,
  chargeRefundFeeHandler,
  waiveRefundFeeHandler,
} from "./admin-disputes.controller.js";
import { moderationRouter } from "./moderation.route.js";
import { createWorkspaceRouter } from "../workspace/workspace.route.js";
import { requireAdminSession } from "./admin-session.middleware.js";

export const adminRouter = Router();

adminRouter.post("/auth/login", loginAdminHandler);

adminRouter.use(requireAdminSession, auditAdminRequests);
adminRouter.use("/moderation", moderationRouter);
adminRouter.get("/audit-log", getAuditLogHandler);
adminRouter.get("/disputes", getDisputesHandler);
adminRouter.get("/disputes/:id", getDisputeCaseHandler);
adminRouter.get("/disputes/:id/messages", getDisputeMessagesHandler);
adminRouter.post("/disputes/:id/entries", addDisputeEntryHandler);
adminRouter.post("/disputes/:id/resolve", resolveDisputeHandler);
adminRouter.post("/disputes/:id/refund-fee", chargeRefundFeeHandler);
adminRouter.post("/disputes/:id/refund-fee-waiver", waiveRefundFeeHandler);
adminRouter.get("/dashboard", getDashboardHandler);
adminRouter.get("/profits", getProfitsHandler);
adminRouter.use("/workspace", createWorkspaceRouter(() => ({ role: "admin" })));
adminRouter.get("/overview/activity", getOverviewActivityHandler);
adminRouter.get("/accounts", getAccountsHandler);
adminRouter.get("/contracts", getContractsHandler);
adminRouter.get("/transactions", getTransactionsHandler);
adminRouter.get("/logs/stream", streamLogsHandler);
adminRouter.get("/system/health", getSystemHealthHandler);
adminRouter.get("/system/redis/keys", scanRedisKeysHandler);
adminRouter.get("/system/redis/keys/:key", getRedisKeyHandler);
