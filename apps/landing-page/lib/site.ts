/** This website's own public address, used in links for search engines and social media. */
export const siteUrl = new URL(process.env.NEXT_PUBLIC_LANDING_PAGE || "http://localhost:3000");

/** Off unless switched on, so test sites with made-up payments don't end up in Google. */
export const allowIndexing = process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";
