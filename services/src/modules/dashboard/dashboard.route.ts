import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import { getClientDashboardHandler, getProDashboardHandler } from "./dashboard.controller.js";

export const dashboardRouter = Router();

dashboardRouter.get("/client", isAuthenticated, getClientDashboardHandler);
// Pro / agency (agency dashboard adds ?scope=agency)
dashboardRouter.get("/pro", isAuthenticated, getProDashboardHandler);
