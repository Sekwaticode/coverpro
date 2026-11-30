import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import {
  getVerificationHandler,
  identityWebhook,
  startVerificationHandler,
} from "./identity.controller.js";

export const identityRouter = Router();

identityRouter.post("/webhook", identityWebhook);
identityRouter.get("/verification", isAuthenticated, getVerificationHandler);
identityRouter.post("/verifications", isAuthenticated, startVerificationHandler);
