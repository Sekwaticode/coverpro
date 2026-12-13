import { RequestHandler } from "express";
import { MAX_SERVICE_PRICE, MIN_SERVICE_PRICE } from "../../config/constants.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireVerifiedOwner } from "../identity/identity.service.js";
import { suggestMilestones } from "./milestone-suggestions.js";
import { requirePayoutDetails } from "../tradesafe/tradesafe.payouts.js";
import { resolveProOwner } from "./listings.owner.js";
import {
  createListing,
  deleteListing,
  getOwnListings,
  getPublicListing,
  getPublicListings,
  setListingStatus,
  updateListing,
} from "./listings.service.js";
import { parseListing, text } from "./listings.validation.js";

const parseStatus = (value: unknown): "ACTIVE" | "PAUSED" | undefined => {
  if (value === undefined) return undefined;
  if (value !== "ACTIVE" && value !== "PAUSED") throw new ApiError(400, "Status is invalid.");
  return value;
};

const idParam = (value: unknown) => {
  if (typeof value !== "string" || !value) throw new ApiError(400, "Listing ID is required.");
  return value;
};

export const getMyListingsHandler: RequestHandler = asyncHandler(async (request, response) => {
  const listings = await getOwnListings(await resolveProOwner(request));
  response.status(200).json({ success: true, message: "Services retrieved.", data: listings });
});

export const createListingHandler: RequestHandler = asyncHandler(async (request, response) => {
  const owner = await resolveProOwner(request, "manager");
  await requireVerifiedOwner(owner);
  const input = parseListing(request.body ?? {});
  await requirePayoutDetails(owner);
  const listing = await createListing(owner, input);
  response.status(201).json({ success: true, message: "Service published.", data: listing });
});

export const updateListingHandler: RequestHandler = asyncHandler(async (request, response) => {
  const owner = await resolveProOwner(request, "manager");
  await requireVerifiedOwner(owner);
  const body = (request.body ?? {}) as Record<string, unknown>;
  const input = { ...parseListing(body), status: parseStatus(body.status) };
  if (input.status === "ACTIVE") await requirePayoutDetails(owner);
  const listing = await updateListing(owner, idParam(request.params.id), input);
  response.status(200).json({ success: true, message: "Service updated.", data: listing });
});

export const setListingStatusHandler: RequestHandler = asyncHandler(async (request, response) => {
  const owner = await resolveProOwner(request, "manager");
  const status = parseStatus(request.body?.status);
  if (!status) throw new ApiError(400, "Status is required.");
  if (status === "ACTIVE") {
    await requireVerifiedOwner(owner);
    await requirePayoutDetails(owner);
  }
  const listing = await setListingStatus(owner, idParam(request.params.id), status);
  response.status(200).json({ success: true, message: "Service updated.", data: listing });
});

export const deleteListingHandler: RequestHandler = asyncHandler(async (request, response) => {
  await deleteListing(await resolveProOwner(request, "manager"), idParam(request.params.id));
  response.status(200).json({ success: true, message: "Service deleted.", data: null });
});

/** POST /listings/suggest-milestones { title, description, category, budget? } */
export const suggestMilestonesHandler: RequestHandler = asyncHandler(async (request, response) => {
  await resolveProOwner(request, "manager");
  const body = (request.body ?? {}) as Record<string, unknown>;
  const budget = Number(body.budget);
  const data = await suggestMilestones(request.auth!.userId, {
    title: text(body.title, "Title", 5, 120),
    description: text(body.description, "Description", 30, 5000),
    category: text(body.category, "Category", 1, 60),
    budget: Number.isFinite(budget) && budget >= MIN_SERVICE_PRICE && budget <= MAX_SERVICE_PRICE ? budget : null,
  });
  response.status(200).json({ success: true, message: "Milestones suggested.", data });
});

const queryText = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

export const getPublicListingsHandler: RequestHandler = asyncHandler(async (request, response) => {
  const offset = Number(request.query.offset ?? 0);
  const page = await getPublicListings({
    query: queryText(request.query.query),
    category: queryText(request.query.category),
    freelancerProfileId: queryText(request.query.freelancerId),
    agencyId: queryText(request.query.agencyId),
    offset: Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : 0,
  });
  response.status(200).json({ success: true, message: "Services retrieved.", data: page });
});

export const getPublicListingHandler: RequestHandler = asyncHandler(async (request, response) => {
  const listing = await getPublicListing(idParam(request.params.id));
  response.status(200).json({ success: true, message: "Service retrieved.", data: listing });
});
