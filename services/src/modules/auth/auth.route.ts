import { Router } from "express";
import { isSignedIn } from "../../middleware/auth.middleware.js";
import { getAuthStatus, signup } from "./auth.controller.js";

export const authRouter = Router();
authRouter.post("/sign-up", signup);
// Tells the dashboards whether an account exists, so it can't require one.
authRouter.get("/status", isSignedIn, getAuthStatus);
