import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export const revalidate = 86400;

const PAGES = ["/", "/talents", "/agencies", "/signup", "/login", "/terms", "/privacy", "/accessibility"];
// The searches return 20 at a time.
const PAGE_SIZE = 20;
const MAX_PROFILES = 1000;

/** Ids of public profiles. If the API can't be reached, the sitemap just has fewer pages. */
const profileIds = async (path: string): Promise<string[]> => {
  const ids: string[] = [];
  try {
    for (let offset = 0; offset < MAX_PROFILES; offset += PAGE_SIZE) {
      const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}${path}?offset=${offset}`, {
        next: { revalidate },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) break;
      const { data } = (await response.json()) as {
        data?: { results?: { id: string }[]; hasMore?: boolean };
      };
      ids.push(...(data?.results ?? []).map(({ id }) => id));
      if (!data?.hasMore) break;
    }
  } catch (error) {
    console.error(`Sitemap: ${path} could not be read.`, error);
  }
  return ids;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [pros, companies] = await Promise.all([
    profileIds("/freelancer/search"),
    profileIds("/agency/search"),
  ]);
  return [
    ...PAGES,
    ...pros.map((id) => `/talent/${id}`),
    ...companies.map((id) => `/agency/${id}`),
  ].map((path) => ({ url: new URL(path, siteUrl).href }));
}
