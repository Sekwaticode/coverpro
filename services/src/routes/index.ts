import { Router } from "express";
import { SERVICE_NAME } from "../config/constants.js";
import { ApiResponse } from "../types/common.types.js";
import { agencyRouter } from "../modules/agency/agency.route.js";
import { authRouter } from "../modules/auth/auth.route.js";
import { clientRouter } from "../modules/client/client.route.js";
import { freelancerRouter } from "../modules/freelancer/freelancer.route.js";
import { notificationRouter } from "../modules/notifications/notifications.route.js";
import { messagingRouter } from "../modules/messaging/messaging.route.js";
import { contractsRouter } from "../modules/contracts/contracts.route.js";
import { identityRouter } from "../modules/identity/identity.route.js";
import { meetingsRouter } from "../modules/meetings/meetings.route.js";
import { adminRouter } from "../modules/admin/admin.route.js";
import { tradesafeRouter } from "../modules/tradesafe/tradesafe.route.js";
import { listingRouter } from "../modules/listings/listings.route.js";
import { dashboardRouter } from "../modules/dashboard/dashboard.route.js";
import { workspaceRouter } from "../modules/workspace/workspace.route.js";
import { accountRouter } from "../modules/account/account.route.js";
import { bookingRouter } from "../modules/bookings/bookings.route.js";
import { readinessHandler } from "./readiness.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/client", clientRouter);
apiRouter.use("/freelancer", freelancerRouter);
apiRouter.use("/listings", listingRouter);
apiRouter.use("/bookings", bookingRouter);
apiRouter.use("/account", accountRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/workspace", workspaceRouter);
apiRouter.use("/notifications", notificationRouter);
apiRouter.use("/conversations", messagingRouter);
apiRouter.use("/contracts", contractsRouter);
apiRouter.use("/identity", identityRouter);
apiRouter.use("/agency", agencyRouter);
apiRouter.use("/meetings", meetingsRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/tradesafe", tradesafeRouter);

apiRouter.get("/health/ready", readinessHandler);

// Railway's deploy check: only says the process is up, so a database hiccup can't fail a deploy.
apiRouter.get("/health", (request, response) => {
  const body: ApiResponse<{
    service: string;
    status: "healthy";
    timestamp: string;
    yourIp: string | undefined;
  }> = {
    success: true,
    message: "Service is healthy",
    data: {
      service: SERVICE_NAME,
      status: "healthy",
      timestamp: new Date().toISOString(),
      // Rate limits go by this address: if it isn't the visitor's, TRUST_PROXY_HOPS is wrong.
      yourIp: request.ip,
    },
  };

  response.status(200).json(body);
});
