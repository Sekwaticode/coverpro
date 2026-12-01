import { Router } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import {
  cancelAgencyInvitationHandler,
  createAgencyHandler,
  getAgencyEarningsOverviewHandler,
  getAgencyEarningsSummaryHandler,
  getAgencyMembershipHandler,
  getAgencyVerificationHandler,
  getAgencyTeamInvitationsHandler,
  getLoggedInAgency,
  getMyAgencyInvitationsHandler,
  getPublicAgencyHandler,
  inviteAgencyMemberHandler,
  removeAgencyMemberHandler,
  resendAgencyInvitationHandler,
  respondToAgencyInvitationHandler,
  searchPublicAgenciesHandler,
  updateAgencyHandler,
  updateAgencyInvitationRoleHandler,
  updateAgencyMemberRoleHandler,
} from "./agency.controller.js";

export const agencyRouter = Router();

agencyRouter.get("/search", searchPublicAgenciesHandler);
agencyRouter.get("/profile/:id", getPublicAgencyHandler);
agencyRouter.get("/mine", isAuthenticated, getLoggedInAgency);
agencyRouter.get("/membership", isAuthenticated, getAgencyMembershipHandler);
agencyRouter.get(
  "/verification",
  isAuthenticated,
  getAgencyVerificationHandler,
);
agencyRouter.post("/", isAuthenticated, createAgencyHandler);
agencyRouter.put("/", isAuthenticated, updateAgencyHandler);
agencyRouter.get(
  "/earnings/summary",
  isAuthenticated,
  getAgencyEarningsSummaryHandler,
);
agencyRouter.get(
  "/earnings/overview",
  isAuthenticated,
  getAgencyEarningsOverviewHandler,
);
agencyRouter.get(
  "/team/invitations",
  isAuthenticated,
  getAgencyTeamInvitationsHandler,
);
agencyRouter.post(
  "/team/invitations",
  isAuthenticated,
  inviteAgencyMemberHandler,
);
agencyRouter.delete(
  "/team/invitations/:invitationId",
  isAuthenticated,
  cancelAgencyInvitationHandler,
);
agencyRouter.patch(
  "/team/invitations/:invitationId",
  isAuthenticated,
  updateAgencyInvitationRoleHandler,
);
agencyRouter.post(
  "/team/invitations/:invitationId/resend",
  isAuthenticated,
  resendAgencyInvitationHandler,
);
agencyRouter.patch(
  "/team/members/:memberId",
  isAuthenticated,
  updateAgencyMemberRoleHandler,
);
agencyRouter.delete(
  "/team/members/:memberId",
  isAuthenticated,
  removeAgencyMemberHandler,
);
agencyRouter.get(
  "/invitations/mine",
  isAuthenticated,
  getMyAgencyInvitationsHandler,
);
agencyRouter.patch(
  "/invitations/:invitationId/respond",
  isAuthenticated,
  respondToAgencyInvitationHandler,
);
