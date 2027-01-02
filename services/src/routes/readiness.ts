/** GET /health/ready: whether the API can do its work, for uptime monitors. */
import type { RequestHandler } from "express";
import { sql } from "drizzle-orm";
import { getNats } from "../config/nats.js";
import { redis } from "../config/redis.js";
import { db } from "../database/client.js";

const TIMEOUT_MS = 4_000;
// Anyone can call this, so the answer is reused for a while instead of asking the database.
const REUSE_MS = 10_000;

const works = async (check: () => Promise<unknown>): Promise<boolean> => {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      check(),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Timed out.")), TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch (error) {
    console.error("Readiness check failed.", error instanceof Error ? error.message : error);
    return false;
  } finally {
    clearTimeout(timer);
  }
};

const runChecks = async () => {
  const [database, cache, events] = await Promise.all([
    works(() => db.execute(sql`SELECT 1`)),
    works(() => (redis.isReady ? redis.ping() : Promise.reject(new Error("Redis is not connected.")))),
    works(async () => (await getNats()).flush()),
  ]);
  return { database, redis: cache, nats: events };
};

let latest: { at: number; checks: ReturnType<typeof runChecks> } | undefined;

export const readinessHandler: RequestHandler = async (_request, response) => {
  if (!latest || Date.now() - latest.at > REUSE_MS) latest = { at: Date.now(), checks: runChecks() };
  const checks = await latest.checks;
  const ready = Object.values(checks).every(Boolean);
  response.status(ready ? 200 : 503).json({
    success: ready,
    message: ready ? "Ready." : "Something the API needs is unavailable.",
    data: checks,
  });
};
