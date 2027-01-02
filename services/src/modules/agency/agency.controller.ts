import { RequestHandler } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { optionalLink } from "../../utils/profile-input.js";
import { ApiResponse } from "../../types/common.types.js";
import { requireText } from "../../config/constants.js";
import { disconnectUser } from "../messaging/messaging.socket.js";
import {
  AgencyData,
  cancelAgencyInvitation,
  createAgency,
  getAgencyEarningsOverview,
  getAgencyForMember,
  getAgencyIdentityForOwner,
  getAgencyIdForMember,
  getAgencyInvitations,
  getAgencyMonthlyEarnings,
  getAgencyOwnerVerification,
  getMyAgencyInvitations,
  getPublicAgencyProfile,
  isAgencyVisible,
  ImageInput,
  inviteAgencyMember,
  PublicAgencyFeedPage,
  PublicAgencyFilters,
  removeAgencyMember,
  resendAgencyInvitation,
  respondToAgencyInvitation,
  searchPublicAgencies,
  updateAgencyInvitationRole,
  updateAgencyMemberRole,
  updateAgencyProfile,
  UpdateAgencyPortfolioInput,
} from "./agency.service.js";

const requireAgencyWebsite = (value: string | undefined): string | undefined => {
  if (!value || !value.trim()) return undefined;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") throw new Error("Unsupported protocol.");
  } catch (error) {
    throw new ApiError(400, "Agency website must be a valid HTTPS URL.");
  }

  return value.trim();
};

const parseTags = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return value
    .filter((tag): tag is string => typeof tag === "string")
    .map((tag) => tag.trim())
    .filter(Boolean);
};

const parseImageInput = (value: unknown): ImageInput | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const url = (value as { url?: unknown }).url;
  if (typeof url !== "string" || !url.trim()) return undefined;

  const imageId = (value as { imageId?: unknown }).imageId;
  return {
    url,
    imageId: typeof imageId === "string" && imageId ? imageId : undefined,
  };
};

const parsePortfolio = (value: unknown): UpdateAgencyPortfolioInput[] => {
  if (!Array.isArray(value)) return [];

  return value.map((rawItem, index) => {
    const item = rawItem as {
      title?: unknown;
      category?: unknown;
      description?: unknown;
      liveUrl?: unknown;
      coverImage?: unknown;
    };

    const coverImage = parseImageInput(item.coverImage);
    if (!coverImage) {
      throw new ApiError(
        400,
        `Portfolio project ${index + 1} needs a cover image.`,
      );
    }

    return {
      title: requireText(
        typeof item.title === "string" ? item.title : undefined,
        `Portfolio project ${index + 1} title`,
      ),
      category: requireText(
        typeof item.category === "string" ? item.category : undefined,
        `Portfolio project ${index + 1} category`,
      ),
      description: requireText(
        typeof item.description === "string" ? item.description : undefined,
        `Portfolio project ${index + 1} description`,
      ),
      liveUrl:
        optionalLink(item.liveUrl, `Portfolio project ${index + 1} link`) ?? undefined,
      coverImage,
    };
  });
};

export const getLoggedInAgency: RequestHandler = asyncHandler(
  async (request, response) => {
    if (!request.auth) {
      throw new ApiError(401, "Authentication is required.");
    }

    if (request.auth.role !== "freelancer") {
      throw new ApiError(403, "A freelancer account is required.");
    }

    const agency = await getAgencyForMember(request.auth.userId);
    const body: ApiResponse<AgencyData | null> = {
      success: true,
      message: agency ? "Agency retrieved." : "No agency found for this account.",
      data: agency,
    };

    response.status(200).json(body);
  },
);

interface CreateAgencyBody {
  name?: string;
  size?: string;
  specialty?: string;
  website?: string;
  overview?: string;
}

export const createAgencyHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    if (!request.auth) {
      throw new ApiError(401, "Authentication is required.");
    }

    if (request.auth.role !== "freelancer") {
      throw new ApiError(403, "A freelancer account is required.");
    }

    const body = request.body as CreateAgencyBody;

    const agency = await createAgency({
      ownerId: request.auth.userId,
      name: requireText(body.name, "Agency name"),
      size: requireText(body.size, "Agency size"),
      specialty: requireText(body.specialty, "Primary specialty"),
      website: requireAgencyWebsite(body.website),
      overview: requireText(body.overview, "Agency overview"),
    });

    const responseBody: ApiResponse<AgencyData> = {
      success: true,
      message: "Agency created.",
      data: agency,
    };

    response.status(201).json(responseBody);
  },
);

interface UpdateAgencyBody {
  name?: string;
  professionalTitle?: string;
  size?: string;
  specialty?: string;
  website?: string;
  overview?: string;
  tags?: unknown;
  avatarImage?: unknown;
  portfolio?: unknown;
}

export const updateAgencyHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    if (!request.auth) {
      throw new ApiError(401, "Authentication is required.");
    }

    if (request.auth.role !== "freelancer") {
      throw new ApiError(403, "A freelancer account is required.");
    }

    const body = request.body as UpdateAgencyBody;

    const agency = await updateAgencyProfile({
      ownerId: request.auth.userId,
      name: requireText(body.name, "Agency name"),
      professionalTitle: requireText(body.professionalTitle, "Profile title"),
      size: requireText(body.size, "Agency size"),
      specialty: requireText(body.specialty, "Primary specialty"),
      website: requireAgencyWebsite(body.website),
      overview: requireText(body.overview, "Profile description"),
      tags: parseTags(body.tags),
      avatarImage: parseImageInput(body.avatarImage),
      portfolio: parsePortfolio(body.portfolio),
    });

    const responseBody: ApiResponse<AgencyData> = {
      success: true,
      message: "Agency profile saved.",
      data: agency,
    };

    response.status(200).json(responseBody);
  },
);

export const getPublicAgencyHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const agencyId = requireText(request.params.id, "Agency");
    const profile = (await isAgencyVisible(agencyId))
      ? await getPublicAgencyProfile(agencyId)
      : null;
    if (!profile) throw new ApiError(404, "Agency profile not found.");

    const body: ApiResponse<AgencyData> = {
      success: true,
      message: "Agency profile retrieved.",
      data: profile,
    };

    response.status(200).json(body);
  },
);

const AGENCY_SORT_VALUES = ["recommended", "rating", "projects", "rate-low"];

export const searchPublicAgenciesHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const query =
      typeof request.query.query === "string" ? request.query.query : "";
    const sort =
      typeof request.query.sort === "string" &&
      AGENCY_SORT_VALUES.includes(request.query.sort)
        ? (request.query.sort as PublicAgencyFilters["sort"])
        : "recommended";
    const offset = Math.max(0, Number(request.query.offset) || 0);
    const sizes =
      typeof request.query.sizes === "string" && request.query.sizes
        ? request.query.sizes.split(",").filter(Boolean)
        : undefined;
    const maxRate = Number(request.query.maxRate);

    const filters: PublicAgencyFilters = {
      query,
      sort,
      sizes,
      specialty:
        typeof request.query.specialty === "string" && request.query.specialty
          ? request.query.specialty
          : undefined,
      verifiedOnly: request.query.verifiedOnly === "true",
      maxRate: Number.isFinite(maxRate) && maxRate > 0 ? maxRate : undefined,
    };

    const page = await searchPublicAgencies(filters, { offset });
    const responseBody: ApiResponse<PublicAgencyFeedPage> = {
      success: true,
      message: "Agency search results retrieved.",
      data: page,
    };

    response.status(200).json(responseBody);
  },
);

export const getAgencyEarningsSummaryHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    if (!request.auth) {
      throw new ApiError(401, "Authentication is required.");
    }

    if (request.auth.role !== "freelancer") {
      throw new ApiError(403, "A freelancer account is required.");
    }

    const agencyId = await getAgencyIdForMember(request.auth.userId);
    const earnings = agencyId
      ? await getAgencyMonthlyEarnings(agencyId)
      : {
          hasEarnings: false,
          currentMonthTotal: 0,
          previousMonthTotal: 0,
          series: [],
        };

    const body: ApiResponse<typeof earnings> = {
      success: true,
      message: "Agency earnings summary retrieved.",
      data: earnings,
    };

    response.status(200).json(body);
  },
);

const requireAgencyAuth = (request: Parameters<RequestHandler>[0]) => {
  if (!request.auth) throw new ApiError(401, "Authentication is required.");
  if (request.auth.role !== "freelancer") {
    throw new ApiError(403, "A freelancer account is required.");
  }
  return request.auth;
};

const requireAgencyOwner = async (userId: string) => {
  const agency = await getAgencyIdentityForOwner(userId);
  if (!agency) {
    throw new ApiError(403, "Only the agency owner can manage the team.");
  }
  return agency;
};

export const getAgencyEarningsOverviewHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agencyId = await getAgencyIdForMember(auth.userId);
    const overview = agencyId
      ? await getAgencyEarningsOverview(agencyId)
      : { lifetime: 0, totalFees: 0, recentEarnings: [] };

    const body: ApiResponse<typeof overview> = {
      success: true,
      message: "Agency earnings overview retrieved.",
      data: overview,
    };

    response.status(200).json(body);
  },
);

export const getAgencyTeamInvitationsHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agencyId = await getAgencyIdForMember(auth.userId);
    const invitations = agencyId ? await getAgencyInvitations(agencyId) : [];

    response.status(200).json({
      success: true,
      message: "Agency invitations retrieved.",
      data: invitations,
    });
  },
);

export const inviteAgencyMemberHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agency = await requireAgencyOwner(auth.userId);

    const email = requireText(request.body?.email, "Email").toLowerCase();
    const role =
      request.body?.memberRole === "Business manager"
        ? "Business manager"
        : "Agency member";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, "Enter a valid email address.");
    }

    const invitation = await inviteAgencyMember(agency.id, agency.name, auth.userId, {
      email,
      role,
    });

    response.status(201).json({
      success: true,
      message: "Invitation sent.",
      data: invitation,
    });
  },
);

export const cancelAgencyInvitationHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agency = await requireAgencyOwner(auth.userId);

    await cancelAgencyInvitation(
      agency.id,
      requireText(request.params.invitationId, "Invitation"),
    );

    response.status(200).json({
      success: true,
      message: "Invitation cancelled.",
      data: null,
    });
  },
);

export const updateAgencyInvitationRoleHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agency = await requireAgencyOwner(auth.userId);

    const role =
      request.body?.memberRole === "Business manager"
        ? "Business manager"
        : "Agency member";

    await updateAgencyInvitationRole(
      agency.id,
      requireText(request.params.invitationId, "Invitation"),
      role,
    );

    response.status(200).json({
      success: true,
      message: "Invitation role updated.",
      data: null,
    });
  },
);

export const resendAgencyInvitationHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agency = await requireAgencyOwner(auth.userId);

    const result = await resendAgencyInvitation(
      agency.id,
      requireText(request.params.invitationId, "Invitation"),
      agency.name,
    );

    response.status(200).json({
      success: true,
      message: "Invitation resent.",
      data: result,
    });
  },
);

export const updateAgencyMemberRoleHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agency = await requireAgencyOwner(auth.userId);

    const role =
      request.body?.memberRole === "Business manager"
        ? "Business manager"
        : "Agency member";

    await updateAgencyMemberRole(
      agency.id,
      requireText(request.params.memberId, "Member"),
      role,
    );

    response.status(200).json({
      success: true,
      message: "Member role updated.",
      data: null,
    });
  },
);

export const removeAgencyMemberHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agency = await requireAgencyOwner(auth.userId);

    const removedId = await removeAgencyMember(
      agency.id,
      requireText(request.params.memberId, "Member"),
    );
    // Open connections would keep receiving the company's chats and notifications.
    disconnectUser(removedId);

    response.status(200).json({
      success: true,
      message: "Member removed.",
      data: null,
    });
  },
);

export const getMyAgencyInvitationsHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const invitations = await getMyAgencyInvitations(auth.userId);

    response.status(200).json({
      success: true,
      message: "Your agency invitations were retrieved.",
      data: invitations,
    });
  },
);

export const respondToAgencyInvitationHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const accept = request.body?.accept === true;

    const result = await respondToAgencyInvitation(
      requireText(request.params.invitationId, "Invitation"),
      auth.userId,
      accept,
    );

    response.status(200).json({
      success: true,
      message: accept ? "Invitation accepted." : "Invitation declined.",
      data: result,
    });
  },
);

export const getAgencyMembershipHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agencyId = await getAgencyIdForMember(auth.userId);

    response.status(200).json({
      success: true,
      message: "Agency membership retrieved.",
      data: { agencyId },
    });
  },
);

export const getAgencyVerificationHandler: RequestHandler = asyncHandler(
  async (request, response) => {
    const auth = requireAgencyAuth(request);
    const agencyId = await getAgencyIdForMember(auth.userId);
    const owner = agencyId ? await getAgencyOwnerVerification(agencyId) : null;

    const data = {
      identityVerified: owner?.identityVerified ?? false,
      isOwner: Boolean(owner && owner.ownerId === auth.userId),
    };

    response.status(200).json({
      success: true,
      message: "Agency verification status retrieved.",
      data,
    });
  },
);
