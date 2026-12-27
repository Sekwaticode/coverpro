/**
 * Everything CoverPro runs on Railway. Steps and secrets: see README.md in this folder.
 *
 *   railway config plan     show what would change (safe)
 *   railway config apply    make the changes
 *
 * Removing something from this file deletes it on Railway at the next apply.
 */
import { defineRailway, github, image, project, redis, service, volume } from "railway/iac";

/**
 * "sandbox": test payments and made-up ID checks.
 * "live": real money and real ID checks. Reads the LIVE_ secrets, which include their own
 * database, so test accounts and test payouts never mix with real ones.
 */
const MODE: "sandbox" | "live" = "sandbox";

const DOMAIN = "sekwaticode.co.za";
/**
 * Railway can't register new domains from this file. Add all six in the dashboard first
 * (README, step 4), then set this to true so later applies keep them.
 */
const DOMAINS_ADDED = true;

const REPO = "Sekwaticode/coverpro";
const BRANCH = "main";
const REGION = "europe-west4-drams3a"; // Amsterdam: the closest to South Africa.

/**
 * Optional features. Add a name once its shared variable exists in Railway:
 * ANTHROPIC_API_KEY (milestone suggestions), DAILY_API_KEY and DAILY_WEBHOOK_SECRET (video calls).
 */
const OPTIONAL_SECRETS: string[] = [];

const live = (MODE as string) === "live";
const PORT = 8080;

const url = {
  landing: `https://${DOMAIN}`,
  freelancer: `https://pro.${DOMAIN}`,
  client: `https://client.${DOMAIN}`,
  agency: `https://agency.${DOMAIN}`,
  admin: `https://admin.${DOMAIN}`,
  api: `https://api.${DOMAIN}`,
};

const common = {
  PORT: String(PORT),
  RAILPACK_NODE_VERSION: "24",
  // The builds need TypeScript and Tailwind, which are development dependencies.
  NPM_CONFIG_INCLUDE: "dev",
};

const fromRepo = (folder: string) => ({
  // checkSuites: a push is only deployed once GitHub's checks (.github/workflows/ci.yml) pass.
  source: github(REPO, { branch: BRANCH, rootDirectory: `/${folder}`, checkSuites: true }),
  build: {
    builder: "RAILPACK" as const,
    buildCommand: "npm run build",
    // Only rebuild a service when its own folder changes.
    watchPatterns: [`/${folder}/**`],
  },
});

const domain = (address: string) =>
  DOMAINS_ADDED ? { domains: [{ domain: new URL(address).hostname, port: PORT }] } : {};

export default defineRailway((ctx) => {
  /** A secret with separate test and live values. Both are shared variables in Railway. */
  const secret = (name: string) => ctx.shared[live ? `LIVE_${name}` : name]!;

  const cache = redis("redis", { region: REGION });

  const nats = service("nats", {
    source: image("nats:2.10-alpine"),
    // "::" accepts both IPv4 and IPv6 on Railway's private network. It has no public address.
    start: "nats-server --addr :: --port 4222 --jetstream --store_dir /data/jetstream",
    volumeMounts: { "/data": volume("nats-data", { region: REGION, sizeMB: 5000 }) },
    replicas: { [REGION]: 1 },
    deploy: { restartPolicyType: "ALWAYS" },
  });

  const api = service("api", {
    ...fromRepo("services"),
    // Not through npm, so the API itself is told to shut down and can finish cleanly.
    start: "node dist/server.js",
    // Updates the database before the new version starts. If it fails, the old one keeps running.
    preDeploy: "npm run db:migrate",
    healthcheck: "/api/v1/health",
    healthcheckTimeout: 120,
    // Exactly one: chat, live notifications and scheduled jobs are kept in this process.
    replicas: { [REGION]: 1 },
    deploy: { restartPolicyType: "ALWAYS", drainingSeconds: 10, sleepApplication: false },
    ...domain(url.api),
    env: {
      ...common,
      // The API refuses made-up ID checks in production mode, so testing runs in development mode.
      NODE_ENV: live ? "production" : "development",
      DATABASE_URL: secret("DATABASE_URL"),
      REDIS_HOST: cache.env.REDISHOST,
      REDIS_PORT: cache.env.REDISPORT,
      REDIS_PASSWORD: cache.env.REDISPASSWORD,
      REDIS_DB: live ? "1" : "0",
      NATS_URL: `nats://\${{${nats.name}.RAILWAY_PRIVATE_DOMAIN}}:4222`,

      LANDING_PAGE: url.landing,
      FREELANCER_DASHBOARD: url.freelancer,
      CLIENT_DASHBOARD: url.client,
      AGENCY_DASHBOARD: url.agency,
      CORS_ORIGINS: url.admin,
      PUBLIC_API_URL: url.api,
      // Two: Railway adds its own edge address after the visitor's. Check with /api/v1/health.
      TRUST_PROXY_HOPS: "2",

      CLERK_SECRET_KEY: secret("CLERK_SECRET_KEY"),
      CLERK_JWT_KEY: secret("CLERK_JWT_KEY"),
      ADMIN_SESSION_SECRET: secret("ADMIN_SESSION_SECRET"),
      IDENTITY_HASH_SECRET: secret("IDENTITY_HASH_SECRET"),

      TRADESAFE_ENV: live ? "production" : "sandbox",
      TRADESAFE_CLIENT_ID: secret("TRADESAFE_CLIENT_ID"),
      TRADESAFE_CLIENT_SECRET: secret("TRADESAFE_CLIENT_SECRET"),
      TRADESAFE_CALLBACK_SECRET: secret("TRADESAFE_CALLBACK_SECRET"),

      VERIFYNOW_MODE: live ? "production" : "sandbox",
      VERIFYNOW_API_KEY: secret("VERIFYNOW_API_KEY"),
      VERIFYNOW_WEBHOOK_SECRET: secret("VERIFYNOW_WEBHOOK_SECRET"),

      IMAGEKIT_PRIVATE_KEY: ctx.shared.IMAGEKIT_PRIVATE_KEY!,
      ONE_MINUTE_LOGS_API_KEY: ctx.shared.ONE_MINUTE_LOGS_API_KEY!,
      // Emails are only written to the logs while testing.
      ...(live
        ? { RESEND_API_KEY: ctx.shared.RESEND_API_KEY!, EMAIL_FROM: ctx.shared.EMAIL_FROM! }
        : {}),
      ...Object.fromEntries(OPTIONAL_SECRETS.map((name) => [name, ctx.shared[name]!])),
    },
  });

  const website = (name: string, folder: string, address: string, healthcheck: string, env = {}) =>
    service(name, {
      ...fromRepo(`apps/${folder}`),
      start: "npm start",
      // Pages may redirect to the login, which would fail the check, so this is never one of those.
      healthcheck,
      healthcheckTimeout: 120,
      replicas: { [REGION]: 1 },
      deploy: { restartPolicyType: "ALWAYS" },
      ...domain(address),
      // NEXT_PUBLIC_ values are built into the pages: changing one needs a new build.
      env: { ...common, NEXT_PUBLIC_SERVER_URI: `${url.api}/api/v1`, ...env },
    });

  const userSite = (name: string, folder: string, address: string, env = {}) =>
    website(name, folder, address, "/coverpro-logo.png", {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: secret("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"),
      CLERK_SECRET_KEY: secret("CLERK_SECRET_KEY"),
      NEXT_PUBLIC_LANDING_PAGE: url.landing,
      NEXT_PUBLIC_FREELANCER_DASHBOARD: url.freelancer,
      NEXT_PUBLIC_CLIENT_DASHBOARD: url.client,
      NEXT_PUBLIC_AGENCY_DASHBOARD: url.agency,
      ...env,
    });

  return project("coverpro", {
    resources: [
      cache,
      nats,
      api,
      // The test site stays out of search engines.
      userSite("landing", "landing-page", url.landing, { NEXT_PUBLIC_ALLOW_INDEXING: String(live) }),
      userSite("freelancer", "freelancer-dashboard", url.freelancer),
      userSite("client", "client-dashboard", url.client),
      userSite("agency", "agency-dashboard", url.agency),
      website("admin", "admin-dashboard", url.admin, "/login", {
        ADMIN_SESSION_SECRET: secret("ADMIN_SESSION_SECRET"),
      }),
    ],
  });
});
