import { Router } from "express";
import {
  getAccountsHandler,
  getContractsHandler,
  getDashboardHandler,
  getJobPostsHandler,
  getOverviewActivityHandler,
  getOverviewHandler,
  getProfitsHandler,
  getProposalsHandler,
  getRedisKeyHandler,
  getSystemHealthHandler,
  getTransactionsHandler,
  scanRedisKeysHandler,
  streamLogsHandler,
} from "./admin.controller.js";
import { auditAdminRequests, getAuditLogHandler, loginAdminHandler } from "./admin-auth.controller.js";
import { getDisputesHandler, resolveDisputeHandler } from "./admin-disputes.controller.js";
import { moderationRouter } from "./moderation.route.js";
import { createWorkspaceRouter } from "../workspace/workspace.route.js";
import { requireAdminSession } from "./admin-session.middleware.js";

export const adminRouter = Router();

adminRouter.post("/auth/login", loginAdminHandler);

adminRouter.use(requireAdminSession, auditAdminRequests);
adminRouter.use("/moderation", moderationRouter);
adminRouter.get("/audit-log", getAuditLogHandler);
adminRouter.get("/disputes", getDisputesHandler);
adminRouter.post("/disputes/:id/resolve", resolveDisputeHandler);
adminRouter.get("/dashboard", getDashboardHandler);
adminRouter.get("/profits", getProfitsHandler);
adminRouter.use("/workspace", createWorkspaceRouter(() => ({ role: "admin" })));
adminRouter.get("/overview", getOverviewHandler);
adminRouter.get("/overview/activity", getOverviewActivityHandler);
adminRouter.get("/accounts", getAccountsHandler);
adminRouter.get("/job-posts", getJobPostsHandler);
adminRouter.get("/proposals", getProposalsHandler);
adminRouter.get("/contracts", getContractsHandler);
adminRouter.get("/transactions", getTransactionsHandler);
adminRouter.get("/logs/stream", streamLogsHandler);
adminRouter.get("/system/health", getSystemHealthHandler);
adminRouter.get("/system/redis/keys", scanRedisKeysHandler);
adminRouter.get("/system/redis/keys/:key", getRedisKeyHandler);
