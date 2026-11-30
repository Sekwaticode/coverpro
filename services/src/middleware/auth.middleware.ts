import { verifyToken } from "@clerk/backend";
import { RequestHandler } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import { env } from "../config/env.js";
import { enforceUserRateLimit } from "./rate-limit.middleware.js";
import {
  ACCOUNT_AUTH_CACHE_TTL_SECONDS,
  getAccountAuthCacheKey,
} from "../config/constants.js";
import { redis } from "../config/redis.js";
import { db } from "../database/client.js";
import { accounts } from "../database/schema.js";
import { and, eq } from "drizzle-orm";

const accountRoles = ["client", "freelancer"] as const;

// With CLERK_JWT_KEY set, tokens are verified offline instead of fetching Clerk JWKS on each cold start.
export const verifyClerkToken = (token: string) =>
  verifyToken(
    token,
    env.clerkJwtKey
      ? { jwtKey: env.clerkJwtKey }
      : { secretKey: env.clerkSecretKey },
  );
type AccountRole = (typeof accountRoles)[number];

interface CachedAccountAuth {
  userId: string;
  role: "client" | "freelancer";
  accountExists: boolean;
  isOnboarded: boolean;
  suspended: boolean;
}

const isAccountRole = (value: unknown): value is AccountRole =>
  typeof value === "string" &&
  accountRoles.some((accountRole) => accountRole === value);

export const getBearerToken = (authorizationHeader: string | undefined) => {
  if (!authorizationHeader?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorizationHeader?.slice("Bearer ".length).trim();
  return token || null;
};

const isAccountAvailable = async (
  requestedRole: "client" | "freelancer",
  userId: string,
): Promise<CachedAccountAuth> => {
  const cacheKey = getAccountAuthCacheKey(userId, requestedRole);
  const cachedValue = await redis.get(cacheKey);

  if (cachedValue) {
    return JSON.parse(cachedValue) as CachedAccountAuth;
  }

  const databaseRole = requestedRole === "client" ? "CLIENT" : "FREELANCER";

  const [account] = await db
    .select({
      isOnboardingComplete: accounts.isOnboardingComplete,
      suspendedAt: accounts.suspended_at,
    })
    .from(accounts)
    .where(and(eq(accounts.auth_id, userId), eq(accounts.role, databaseRole)))
    .limit(1);

  const accountAuth: CachedAccountAuth = {
    userId,
    accountExists: Boolean(account),
    role: requestedRole,
    isOnboarded: account?.isOnboardingComplete === true,
    suspended: Boolean(account?.suspendedAt),
  };

  // Only real accounts are cached, so a new sign-up is recognised straight away.
  if (accountAuth.accountExists && !accountAuth.suspended) {
    await redis.setEx(
      cacheKey,
      ACCOUNT_AUTH_CACHE_TTL_SECONDS,
      JSON.stringify(accountAuth),
    );
  }

  return accountAuth;
};

const assertNotSuspended = (account: CachedAccountAuth) => {
  if (account.suspended) {
    throw new ApiError(
      403,
      `Your account is suspended. Contact ${env.email.support} if you think this is a mistake.`,
    );
  }
};

/** Makes the next request look the account up again (after suspending it, for example). */
export const forgetAccountAuth = (userId: string) =>
  redis.del([
    getAccountAuthCacheKey(userId, "client"),
    getAccountAuthCacheKey(userId, "freelancer"),
  ]);

export const authenticateAccount = async (
  token: unknown,
  requestedRole: unknown,
) => {
  if (typeof token !== "string" || !token) {
    throw new ApiError(401, "Authentication token is required.");
  }
  if (!isAccountRole(requestedRole)) {
    throw new ApiError(400, "A valid account role is required.");
  }
  if (!env.clerkSecretKey && !env.clerkJwtKey) {
    throw new ApiError(503, "Authentication is not configured.");
  }

  try {
    const claims = await verifyClerkToken(token);
    const account = await isAccountAvailable(requestedRole, claims.sub);
    assertNotSuspended(account);
    return {
      ...account,
      sessionId: typeof claims.sid === "string" ? claims.sid : undefined,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Sign-up authentication failed:", error);
    throw new ApiError(401, "Authentication token is invalid or expired.");
  }
};

/**
 * Verifies the Clerk token and looks up the caller's account for the role they asked for.
 * Doesn't require that account to exist: only for sign-up status checks.
 */
export const isSignedIn: RequestHandler = asyncHandler(
  async (request, response, next) => {
    const token = getBearerToken(request?.headers.authorization);
    const requestedRole = request.body?.role ?? request?.query.role;

    if (!token) {
      throw new ApiError(401, "Please do login to access this API!");
    }

    if (!isAccountRole(requestedRole)) {
      throw new ApiError(400, "A valid account role is required.");
    }

    let claims: Awaited<ReturnType<typeof verifyToken>>;

    try {
      claims = await verifyClerkToken(token);
    } catch (error) {
      console.error("Token verification failed:", error);
      throw new ApiError(401, "Authentication token is invalid or expired.");
    }

    await enforceUserRateLimit(claims.sub, response);

    const accountAuth = await isAccountAvailable(requestedRole, claims.sub);
    assertNotSuspended(accountAuth);

    request.auth = {
      userId: claims.sub,
      sessionId: typeof claims.sid === "string" ? claims.sid : undefined,
      role: requestedRole,
      accountExists: accountAuth.accountExists,
      isOnboarded: accountAuth.isOnboarded,
    };

    next();
  },
);

/**
 * The role in a request is only what the caller claims to be, so every other route also
 * requires an account registered with that role. Each user has exactly one account.
 */
const requireAccount: RequestHandler = (request, _response, next) => {
  next(
    request.auth?.accountExists
      ? undefined
      : new ApiError(403, "Your account doesn't have access to this."),
  );
};

export const isAuthenticated: RequestHandler[] = [isSignedIn, requireAccount];
