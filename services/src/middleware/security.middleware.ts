import cors from "cors";
import express, { type RequestHandler } from "express";
import { env } from "../config/env.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { getBearerToken, verifyClerkToken } from "./auth.middleware.js";

/** The API only serves JSON, PDFs and event streams, so nothing may be framed or scripted. */
export const securityHeaders: RequestHandler = (_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (env.isProduction) {
    response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
};

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** Requests without an Origin (servers, webhooks) aren't subject to CORS. */
export const isAllowedOrigin = (origin: string | undefined): boolean =>
  !origin ||
  env.allowedOrigins.includes(origin) ||
  (!env.isProduction && LOCALHOST.test(origin));

export const corsOrigin = (
  origin: string | undefined,
  callback: (error: Error | null, allow?: boolean) => void,
) => callback(null, isAllowedOrigin(origin));

export const restrictedCors = cors({ origin: corsOrigin, maxAge: 600 });

// Profiles, portfolios and chat attachments are sent as base64, so signed-in users may
// send large bodies. Everyone else gets a small limit.
const SMALL_BODY_BYTES = 1024 * 1024;
const smallJson = express.json({ limit: SMALL_BODY_BYTES });
const largeJson = express.json({ limit: "20mb" });

export const parseJsonBody: RequestHandler = asyncHandler(async (request, response, next) => {
  if (Number(request.headers["content-length"] ?? 0) <= SMALL_BODY_BYTES) {
    smallJson(request, response, next);
    return;
  }
  const token = getBearerToken(request.headers.authorization);
  try {
    if (!token) throw new Error("No token.");
    await verifyClerkToken(token);
  } catch {
    throw new ApiError(413, "Request is too large.");
  }
  largeJson(request, response, next);
});
