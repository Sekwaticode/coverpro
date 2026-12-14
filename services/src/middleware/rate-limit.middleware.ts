import type { RequestHandler, Response } from "express";
import { env } from "../config/env.js";
import { redis } from "../config/redis.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";

const MINUTE_SECONDS = 60;

const windowKey = (scope: string, id: string, windowSeconds: number) =>
  `ratelimit:${scope}:${id}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;

/** Counts one hit in the current fixed window and returns the total so far. */
const countHit = async (scope: string, id: string, windowSeconds: number) => {
  // Unlike single commands, a multi has no timeout: it would wait until Redis is back.
  if (!redis.isReady) throw new ApiError(503, "Please try again in a moment.");
  const key = windowKey(scope, id, windowSeconds);
  const [count] = await redis.multi().incr(key).expire(key, windowSeconds).exec();
  return Number(count);
};

const tooMany = (response: Response, windowSeconds: number) => {
  response.setHeader("Retry-After", String(windowSeconds));
  return new ApiError(429, "Too many requests. Please wait a moment and try again.");
};

/** If Redis is down the request is allowed: general limits must not cause an outage. */
const enforce = async (scope: string, id: string, max: number, response: Response) => {
  let count: number;
  try {
    count = await countHit(scope, id, MINUTE_SECONDS);
  } catch (error) {
    console.error("Rate limit check failed.", error);
    return;
  }
  if (count > max) throw tooMany(response, MINUTE_SECONDS);
};

export const limitByIp: RequestHandler = asyncHandler(async (request, response, next) => {
  await enforce("ip", request.ip ?? "unknown", env.rateLimit.ipPerMinute, response);
  next();
});

export const enforceUserRateLimit = (userId: string, response: Response) =>
  enforce("user", userId, env.rateLimit.userPerMinute, response);

/** A cap on something that costs money per use. Fails closed. */
export const consumeQuota = async (
  scope: string,
  id: string,
  max: number,
  windowSeconds: number,
  message: string,
) => {
  if ((await countHit(scope, id, windowSeconds)) > max) throw new ApiError(429, message);
};

// ---------------------------------------------------------------------------
// Sign-in attempts. Only failures count. Unlike the limits above this fails closed.

const LOGIN_WINDOW_SECONDS = 15 * 60;

export type LoginLimit = { scope: string; id: string; max: number };

/**
 * Reserves an attempt before the password is checked, so parallel guesses can't slip
 * past the limit. Call `clearLoginAttempts` once the sign-in succeeds.
 */
export const reserveLoginAttempt = async (limits: LoginLimit[], response: Response) => {
  for (const { scope, id, max } of limits) {
    if ((await countHit(scope, id, LOGIN_WINDOW_SECONDS)) > max) {
      response.setHeader("Retry-After", String(LOGIN_WINDOW_SECONDS));
      throw new ApiError(429, "Too many sign-in attempts. Please try again in 15 minutes.");
    }
  }
};

export const clearLoginAttempts = async (limits: LoginLimit[]) => {
  for (const { scope, id } of limits) await redis.del(windowKey(scope, id, LOGIN_WINDOW_SECONDS));
};
