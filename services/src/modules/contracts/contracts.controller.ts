import { RequestHandler } from "express";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { filesFrom } from "../../utils/uploaded-files.js";
import { requireClientAuth as requireClient } from "../listings/listings.owner.js";
import { requireFreelancer } from "../freelancer/freelancer.controller.js";
import { getAgencyIdForMember } from "../agency/agency.service.js";
import {
  startNextMilestone,
  getAccountContracts,
  submitContractMilestone,
  reviewContractMilestone,
  finishContractWithReview,
} from "./contracts.service.js";
import { sendNotification } from "../../events/publisher.js";
import { emitConversationUpdate } from "../messaging/messaging.socket.js";

const requireUuid = (value: unknown, label: string) => {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new ApiError(400, `${label} is invalid.`);
  }
  return value;
};

export const startMilestoneFundingCheckout: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireClient(request);
    const requirements =
      typeof request.body?.requirements === "string"
        ? request.body.requirements.trim()
        : "";
    if (requirements.length > 500) {
      throw new ApiError(400, "Milestone requirements are too long.");
    }
    const url = await startNextMilestone(
      auth.userId,
      requireUuid(request.params.contractId, "Contract"),
      requireUuid(request.params.milestoneId, "Milestone"),
      requirements || undefined,
    );
    response.status(200).json({
      success: true,
      message: "Milestone started.",
      data: { url },
    });
  },
);

export const getClientContracts: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireClient(request);
    const contracts = await getAccountContracts(auth.userId, "client");
    response.status(200).json({
      success: true,
      message: "Client contracts retrieved.",
      data: contracts,
    });
  },
);

export const getFreelancerContracts: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireFreelancer(request);
    const scope = request.query.scope === "agency" ? "agency" : "default";
    const agencyId =
      scope === "agency" ? await getAgencyIdForMember(auth.userId) : null;
    const contracts =
      scope === "agency"
        ? agencyId
          ? await getAccountContracts(auth.userId, "agency", agencyId)
          : []
        : await getAccountContracts(auth.userId, "freelancer");
    response.status(200).json({
      success: true,
      message: "Freelancer contracts retrieved.",
      data: contracts,
    });
  },
);

export const submitMilestoneWork: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireFreelancer(request);
    const scope = request.query.scope === "agency" ? "agency" : "default";
    const agencyId =
      scope === "agency" ? await getAgencyIdForMember(auth.userId) : null;
    if (scope === "agency" && !agencyId) {
      throw new ApiError(403, "No agency account found.");
    }
    const submissionMessage =
      typeof request.body?.submissionMessage === "string"
        ? request.body.submissionMessage.trim()
        : "";
    if (submissionMessage.length < 10) {
      throw new ApiError(
        400,
        "Submission message must be at least 10 characters.",
      );
    }

    const rawLink =
      typeof request.body?.submissionDeliveryLink === "string"
        ? request.body.submissionDeliveryLink.trim()
        : "";
    if (rawLink) {
      try {
        const url = new URL(rawLink);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        throw new ApiError(400, "Submission delivery link is invalid.");
      }
    }

    const files = filesFrom(request.body);

    const milestone = await submitContractMilestone(
      requireUuid(request.params.contractId, "Contract"),
      requireUuid(request.params.milestoneId, "Milestone"),
      auth.userId,
      submissionMessage,
      rawLink || undefined,
      agencyId,
      files,
    );

    await emitConversationUpdate(milestone.conversationId, auth.userId);
    await sendNotification({
      recipientId: milestone.clientId,
      type: "MILESTONE_SUBMITTED",
      title: "Milestone submitted for review",
      message: `Work was submitted for “${milestone.milestoneTitle}”.`,
      link: `/messages?conversationId=${milestone.conversationId}`,
      metadata: {
        contractId: milestone.contractId,
        milestoneId: milestone.milestoneId,
      },
    });

    response.status(200).json({
      success: true,
      message: "Milestone submitted for review.",
      data: {
        milestoneId: milestone.milestoneId,
        paymentRequestedAt: new Date(),
      },
    });
  },
);

export const reviewMilestoneWork: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireClient(request);
    const action = request.body?.action;
    if (action !== "APPROVE" && action !== "REQUEST_CHANGES") {
      throw new ApiError(400, "Milestone review action is invalid.");
    }
    const feedback =
      typeof request.body?.feedback === "string"
        ? request.body.feedback.trim()
        : "";
    if (action === "REQUEST_CHANGES" && !feedback) {
      throw new ApiError(400, "Modification message is required.");
    }
    const milestone = await reviewContractMilestone(
      requireUuid(request.params.contractId, "Contract"),
      requireUuid(request.params.milestoneId, "Milestone"),
      auth.userId,
      action,
      feedback || undefined,
    );

    await emitConversationUpdate(milestone.conversationId, auth.userId);
    await sendNotification(
      milestone.agencyId
        ? {
            agencyId: milestone.agencyId,
            type: milestone.approved
              ? "MILESTONE_APPROVED"
              : "MILESTONE_CHANGES_REQUESTED",
            title: milestone.approved
              ? "Milestone accepted"
              : "Modifications requested",
            message: milestone.approved
              ? `Your work for “${milestone.milestoneTitle}” was accepted.${milestone.escrowRelease ? " TradeSafe releases your payment within 1 day." : ""}`
              : `The client requested modifications for “${milestone.milestoneTitle}”.`,
            link: `/messages?conversationId=${milestone.conversationId}`,
            metadata: {
              contractId: milestone.contractId,
              milestoneId: milestone.milestoneId,
            },
          }
        : {
            recipientId: milestone.freelancerId,
            type: milestone.approved
              ? "MILESTONE_APPROVED"
              : "MILESTONE_CHANGES_REQUESTED",
            title: milestone.approved
              ? "Milestone accepted"
              : "Modifications requested",
            message: milestone.approved
              ? `Your work for “${milestone.milestoneTitle}” was accepted.${milestone.escrowRelease ? " TradeSafe releases your payment within 1 day." : ""}`
              : `The client requested modifications for “${milestone.milestoneTitle}”.`,
            link: `/messages?conversationId=${milestone.conversationId}`,
            metadata: {
              contractId: milestone.contractId,
              milestoneId: milestone.milestoneId,
            },
          },
    );

    response.status(200).json({
      success: true,
      message: milestone.approved
        ? "Milestone work accepted."
        : "Modifications requested.",
      data: { milestoneId: milestone.milestoneId },
    });
  },
);

export const finishContract: RequestHandler = asyncHandler(
  async (request, response) => {
    if (!request.auth) throw new ApiError(401, "Authentication is required.");
    const role = request.auth.role;
    if (role !== "client" && role !== "freelancer") {
      throw new ApiError(403, "A marketplace account is required.");
    }
    const rating = Number(request.body?.rating);
    const comment =
      typeof request.body?.comment === "string"
        ? request.body.comment.trim()
        : "";
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ApiError(400, "Rating must be between 1 and 5.");
    }
    if (comment.length < 10 || comment.length > 1000) {
      throw new ApiError(400, "Review must be 10–1000 characters.");
    }

    const scope =
      role === "freelancer" && request.query.scope === "agency"
        ? "agency"
        : "default";
    const agencyId =
      scope === "agency" ? await getAgencyIdForMember(request.auth.userId) : null;
    if (scope === "agency" && !agencyId) {
      throw new ApiError(403, "No agency account found.");
    }

    const contract = await finishContractWithReview(
      requireUuid(request.params.contractId, "Contract"),
      request.auth.userId,
      role,
      rating,
      comment,
      agencyId,
    );

    if (contract.conversationId && contract.newlyCompleted) {
      await emitConversationUpdate(
        contract.conversationId,
        request.auth.userId,
      );
    }
    await sendNotification(
      contract.agencyId
        ? {
            agencyId: contract.agencyId,
            type: contract.newlyCompleted
              ? "CONTRACT_COMPLETED"
              : "REVIEW_RECEIVED",
            title: contract.newlyCompleted
              ? "Contract completed"
              : "New review received",
            message: contract.newlyCompleted
              ? `The contract “${contract.title}” was completed.`
              : `You received a review for “${contract.title}”.`,
            link: `/contracts?contractId=${contract.id}`,
            metadata: { contractId: contract.id },
          }
        : {
            recipientId: contract.revieweeId,
            type: contract.newlyCompleted
              ? "CONTRACT_COMPLETED"
              : "REVIEW_RECEIVED",
            title: contract.newlyCompleted
              ? "Contract completed"
              : "New review received",
            message: contract.newlyCompleted
              ? `The contract “${contract.title}” was completed.`
              : `You received a review for “${contract.title}”.`,
            link: `/contracts?contractId=${contract.id}`,
            metadata: { contractId: contract.id },
          },
    );

    response.status(200).json({
      success: true,
      message: contract.newlyCompleted
        ? "Contract completed and review submitted."
        : "Review submitted.",
      data: { contractId: contract.id, status: "COMPLETED" },
    });
  },
);
