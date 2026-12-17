import "dotenv/config";

const parseRedisDatabase = (value: string | undefined): number => {
  const database = Number(value ?? 0);

  if (!Number.isInteger(database) || database < 0) {
    throw new Error("REDIS_DB must be a non-negative integer.");
  }

  return database;
};

const parsePort = (value: string | undefined): number => {
  const port = Number(value ?? 4000);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  return port;
};

const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";

const parseTradeSafeEnvironment = (value: string | undefined): "sandbox" | "production" => {
  if (!value && !isProduction) return "sandbox";
  if (value !== "sandbox" && value !== "production") {
    throw new Error('TRADESAFE_ENV must be "sandbox" or "production".');
  }
  return value;
};

const parsePositive = (name: string, fallback: number): number => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
};

/** How many proxies sit in front of the API; request.ip is wrong (or spoofable) otherwise. */
const parseProxyHops = (value: string | undefined): number => {
  const hops = Number(value ?? 0);
  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error("TRUST_PROXY_HOPS must be a non-negative integer.");
  }
  return hops;
};

const parseVerifyNowMode = (value: string | undefined): "sandbox" | "production" => {
  if (!value && !isProduction) return "sandbox";
  if (value !== "sandbox" && value !== "production") {
    throw new Error('VERIFYNOW_MODE must be "sandbox" or "production".');
  }
  // Sandbox results are made up, so they must never verify a real person.
  if (isProduction && value !== "production") {
    throw new Error("VERIFYNOW_MODE must be production when NODE_ENV is production.");
  }
  return value;
};

/** "true" or "false"; anything else is a typo worth failing on. */
const parseFlag = (name: string, fallback = false): boolean => {
  const value = process.env[name]?.trim().toLowerCase();
  if (!value) return fallback;
  if (value !== "true" && value !== "false") {
    throw new Error(`${name} must be "true" or "false".`);
  }
  return value === "true";
};

const requireInProduction =(name: string): string | undefined => {
  const value = process.env[name] || undefined;
  if (isProduction && !value) throw new Error(`${name} must be set in production.`);
  return value;
};

/** Only an HTTPS address: VerifyNow won't call or return to anything else. */
const httpsUrl = (value: string | undefined): string | undefined =>
  value?.startsWith("https://") ? value.replace(/\/$/, "") : undefined;

/** Sites whose pages may call this API from a browser. */
const parseAllowedOrigins = (): string[] => {
  const configured = [
    process.env.LANDING_PAGE,
    process.env.FREELANCER_DASHBOARD,
    process.env.CLIENT_DASHBOARD,
    process.env.AGENCY_DASHBOARD,
    ...(process.env.CORS_ORIGINS ?? "").split(","),
  ]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))
    .map((value) => new URL(value).origin);
  if (isProduction && !process.env.LANDING_PAGE) {
    throw new Error("LANDING_PAGE must be set in production (allowed CORS origin).");
  }
  return [...new Set(configured)];
};

export const env = {
  port: parsePort(process.env.PORT),
  clerkSecretKey: process.env.CLERK_SECRET_KEY,
  // PEM public key from Clerk Dashboard → API Keys; "\n" escapes allowed for single-line .env values.
  clerkJwtKey: process.env.CLERK_JWT_KEY?.replace(/\\n/g, "\n"),
  nodeEnv,
  isProduction,
  allowedOrigins: parseAllowedOrigins(),
  trustProxyHops: parseProxyHops(requireInProduction("TRUST_PROXY_HOPS")),
  rateLimit: {
    // Per IP. Generous: the Next.js servers call the API for every user from one address.
    ipPerMinute: parsePositive("RATE_LIMIT_IP_PER_MINUTE", 1200),
    userPerMinute: parsePositive("RATE_LIMIT_USER_PER_MINUTE", 300),
  },
  redis: {
    host: process.env.REDIS_HOST ?? "localhost",
    port: parsePort(process.env.REDIS_PORT ?? "6379"),
    password: process.env.REDIS_PASSWORD || undefined,
    database: parseRedisDatabase(process.env.REDIS_DB),
  },
  imageKitPrivateKey: process.env.IMAGEKIT_PRIVATE_KEY,
  dailyApiKey: process.env.DAILY_API_KEY,
  dailyWebhookSecret: process.env.DAILY_WEBHOOK_SECRET,
  // This API's own public address, e.g. https://api.coverpro.co.za (for provider callbacks).
  publicApiUrl: httpsUrl(process.env.PUBLIC_API_URL),
  landingPage: process.env.LANDING_PAGE,
  email: {
    resendApiKey: requireInProduction("RESEND_API_KEY"),
    // e.g. CoverPro <notifications@coverpro.co.za>
    from: requireInProduction("EMAIL_FROM"),
    // Where new support requests and reports are announced.
    support: process.env.SUPPORT_EMAIL || "hello@coverpro.co.za",
  },
  verifyNow: {
    apiKey: process.env.VERIFYNOW_API_KEY || undefined,
    mode: parseVerifyNowMode(process.env.VERIFYNOW_MODE),
    webhookSecret: process.env.VERIFYNOW_WEBHOOK_SECRET || undefined,
    // Keys the hash that spots an ID used on two accounts. Must never change.
    hashSecret: process.env.IDENTITY_HASH_SECRET || undefined,
  },
  // Pros must be verified to work. While VerifyNow is in sandbox the check is
  // optional (pros can still try it) unless IDENTITY_REQUIRED=true.
  identityRequired:
    isProduction ||
    (Boolean(process.env.VERIFYNOW_API_KEY) &&
      (process.env.VERIFYNOW_MODE === "production" || parseFlag("IDENTITY_REQUIRED"))),
  oneMinuteLogsApiKey: process.env.ONE_MINUTE_LOGS_API_KEY,
  adminSessionSecret: process.env.ADMIN_SESSION_SECRET,
  freelancerDashboard: process.env.FREELANCER_DASHBOARD,
  clientDashboard: process.env.CLIENT_DASHBOARD,
  agencyDashboard: process.env.AGENCY_DASHBOARD,
  natsUrl: process.env.NATS_URL ?? "nats://localhost:4222",
  tradesafe: {
    clientId: process.env.TRADESAFE_CLIENT_ID,
    clientSecret: process.env.TRADESAFE_CLIENT_SECRET,
    // "sandbox" uses TradeSafe's developer API; "production" uses the live API.
    // Defaults to sandbox, except in production where it must be set.
    environment: parseTradeSafeEnvironment(process.env.TRADESAFE_ENV),
    // Random string appended to the callback URL (?token=...) so only TradeSafe can call it.
    callbackSecret: process.env.TRADESAFE_CALLBACK_SECRET,
    // Also reject callbacks from outside TradeSafe's published IPs. Off by default.
    callbackIpAllowlist: parseFlag("TRADESAFE_CALLBACK_IP_ALLOWLIST"),
  },
  // The API is reached through a cloudflared tunnel on this machine, so CF-Connecting-IP
  // can be trusted on requests that arrive from the local cloudflared.
  cloudflareTunnel: parseFlag("CLOUDFLARE_TUNNEL"),
} as const;
