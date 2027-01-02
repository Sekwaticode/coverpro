/** Checks on what people put in their profile. No database imports, so it can be tested alone. */
import { ApiError } from "./api-error.js";

export type StoredImage = { imageId: string; url: string };

/**
 * An image kept from before. The id decides which file is deleted when the image is removed,
 * and ids are public in profiles, so only the owner's own images are accepted, always with
 * the address stored for them.
 */
export const keepOwnImage = (imageId: string | undefined, own: StoredImage[]): StoredImage => {
  const image = imageId ? own.find((item) => item.imageId === imageId) : undefined;
  if (!image) throw new ApiError(400, "One of the images is invalid. Please upload it again.");
  return { imageId: image.imageId, url: image.url };
};

/** An optional web address shown as a link. "example.com" becomes "https://example.com". */
export const optionalLink = (value: unknown, name: string): string | null => {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  const invalid = new ApiError(400, `${name} must be a valid web address.`);
  if (text.length > 2000) throw invalid;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw invalid;
    return url.href;
  } catch {
    throw invalid;
  }
};
