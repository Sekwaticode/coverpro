/** Names and photos of people from Clerk, for public lists. Kept in Redis for a few minutes. */
import { createClerkClient } from "@clerk/backend";
import { env } from "../config/env.js";
import { redis } from "../config/redis.js";

export type PublicUser = { fullName: string | null; imageUrl: string | null };

const TTL_SECONDS = 5 * 60;
const MAX_PER_REQUEST = 100;
const cacheKey = (userId: string) => `public-user:v1:${userId}`;

/** One request to Clerk for everyone not in the cache. People it can't find are left out. */
export const getPublicUsers = async (userIds: string[]): Promise<Map<string, PublicUser>> => {
  const found = new Map<string, PublicUser>();
  const ids = [...new Set(userIds)];
  if (!ids.length || !env.clerkSecretKey) return found;

  // The cache is only a shortcut: without Redis, Clerk is asked for everyone.
  const cached = redis.isReady ? await redis.mGet(ids.map(cacheKey)).catch(() => []) : [];
  ids.forEach((id, index) => {
    const value = cached[index];
    if (value) found.set(id, JSON.parse(value) as PublicUser);
  });

  const missing = ids.filter((id) => !found.has(id));
  const clerk = createClerkClient({ secretKey: env.clerkSecretKey });
  for (let start = 0; start < missing.length; start += MAX_PER_REQUEST) {
    const userId = missing.slice(start, start + MAX_PER_REQUEST);
    try {
      const { data } = await clerk.users.getUserList({ userId, limit: MAX_PER_REQUEST });
      for (const user of data) {
        const value = { fullName: user.fullName, imageUrl: user.imageUrl || null };
        found.set(user.id, value);
        if (redis.isReady) {
          await redis.setEx(cacheKey(user.id), TTL_SECONDS, JSON.stringify(value)).catch(() => undefined);
        }
      }
    } catch (error) {
      console.error("Names could not be loaded from Clerk.", error);
    }
  }
  return found;
};
