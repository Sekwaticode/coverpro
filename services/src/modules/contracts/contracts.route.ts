import { Router } from "express";
import {
  acceptCancellationHandler,
  cancelContractHandler,
  declineCancellationHandler,
  getCancellationFeeHandler,
  requestCancellationHandler,
  withdrawCancellationHandler,
} from "./cancellation.controller.js";
import {
  addDisputeStatementHandler,
  getDisputeEntriesHandler,
  openDisputeHandler,
  withdrawDisputeHandler,
} from "./disputes.controller.js";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import {
  getClientContracts,
  getFreelancerContracts,
  submitMilestoneWork,
  reviewMilestoneWork,
  startMilestoneFundingCheckout,
  finishContract,
} from "./contracts.controller.js";

export const contractsRouter = Router();

contractsRouter.get("/client", isAuthenticated, getClientContracts);
contractsRouter.get("/freelancer", isAuthenticated, getFreelancerContracts);
contractsRouter.patch(
  "/:contractId/milestones/:milestoneId/submit",
  isAuthenticated,
  submitMilestoneWork,
);
contractsRouter.patch(
  "/:contractId/milestones/:milestoneId/review",
  isAuthenticated,
  reviewMilestoneWork,
);
contractsRouter.post(
  "/:contractId/milestones/:milestoneId/checkout",
  isAuthenticated,
  startMilestoneFundingCheckout,
);
contractsRouter.post("/:contractId/finish", isAuthenticated, finishContract);
// Disputes: either side opens one; CoverPro's team resolves it.
contractsRouter.post("/:contractId/disputes", isAuthenticated, openDisputeHandler);
contractsRouter.get("/:contractId/disputes/:disputeId/entries", isAuthenticated, getDisputeEntriesHandler);
contractsRouter.post("/:contractId/disputes/:disputeId/entries", isAuthenticated, addDisputeStatementHandler);
contractsRouter.post("/:contractId/disputes/:disputeId/withdraw", isAuthenticated, withdrawDisputeHandler);
// Cancellation: the pro cancels directly; the client requests and the pro responds.
contractsRouter.get("/:contractId/refund-fee", isAuthenticated, getCancellationFeeHandler);
contractsRouter.post("/:contractId/cancel", isAuthenticated, cancelContractHandler);
contractsRouter.post("/:contractId/cancellation-requests", isAuthenticated, requestCancellationHandler);
contractsRouter.post("/:contractId/cancellation-requests/:requestId/accept", isAuthenticated, acceptCancellationHandler);
contractsRouter.post("/:contractId/cancellation-requests/:requestId/decline", isAuthenticated, declineCancellationHandler);
contractsRouter.post("/:contractId/cancellation-requests/:requestId/withdraw", isAuthenticated, withdrawCancellationHandler);
