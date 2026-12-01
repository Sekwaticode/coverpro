import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import {
  getFreelancerEarningsCertificate,
  getFreelancerEarningsOverviewHandler,
  getFreelancerEarningsSummary,
  getLoggedInFreelancerProfile,
  getPublicFreelancer,
  searchPublicFreelancersHandler,
  upsertFreelanceProfile,
} from "./freelancer.controller.js";

export const freelancerRouter = Router();

freelancerRouter.get("/profile", isAuthenticated, getLoggedInFreelancerProfile);
freelancerRouter.get("/search", searchPublicFreelancersHandler);
freelancerRouter.get("/profile/:id", getPublicFreelancer);
freelancerRouter.put("/profile", isAuthenticated, upsertFreelanceProfile);
freelancerRouter.get(
  "/earnings/summary",
  isAuthenticated,
  getFreelancerEarningsSummary,
);
freelancerRouter.get(
  "/earnings/overview",
  isAuthenticated,
  getFreelancerEarningsOverviewHandler,
);
freelancerRouter.get(
  "/earnings/certificate",
  isAuthenticated,
  getFreelancerEarningsCertificate,
);

