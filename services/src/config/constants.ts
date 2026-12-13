import { ApiError } from "../utils/api-error.js";

export const API_PREFIX = "/api/v1";
export const SERVICE_NAME = "coverpro-services";
/** The project's name in One Minute Logs. Kept, so earlier logs stay in the same place. */
export const LOG_PROJECT = "OneMarketPlace";

export const ACCOUNT_AUTH_CACHE_TTL_SECONDS = 10 * 60;
export const getAccountAuthCacheKey = (
  userId: string,
  role: "client" | "freelancer",
): string => `account:auth:v3:${userId}:${role}`;

export const requireText = (
  value: string | undefined | string[],
  fieldName: string,
): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(400, `${fieldName} is required.`);
  }

  return value.trim();
};

export const requireWebsite = (value: string | undefined): string => {
  const website = requireText(value, "Company website");

  try {
    const url = new URL(website);

    if (url.protocol !== "https:") {
      throw new Error("Unsupported protocol.");
    }
  } catch (error) {
    throw new ApiError(400, "Company website must be a valid HTTP URL.");
  }

  return website;
};

export const PLATFORM_FEE_RATE = 0.1;

/** TradeSafe doesn't accept escrows below this total (rand). */
export const MIN_SERVICE_PRICE = 50;
export const MAX_SERVICE_PRICE = 1_000_000;

/** Submitted milestones the client hasn't reviewed are approved after this many days. */
export const AUTO_APPROVE_AFTER_DAYS = 7;