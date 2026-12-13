/** Checks what a pro enters for a service. No database or network, so it can be tested alone. */
import { MAX_SERVICE_PRICE, MIN_SERVICE_PRICE } from "../../config/constants.js";
import type { ListingMilestone } from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import type { ListingInput } from "./listings.service.js";

const MAX_MILESTONES = 10;

export const text = (value: unknown, name: string, min: number, max: number) => {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length < min) {
    throw new ApiError(400, min <= 1 ? `${name} is required.` : `${name} must be at least ${min} characters.`);
  }
  if (result.length > max) throw new ApiError(400, `${name} must be at most ${max} characters.`);
  return result;
};

export const parseListing = (body: Record<string, unknown>): ListingInput => {
  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 10)
    : [];

  if (!Array.isArray(body.milestones) || !body.milestones.length) {
    throw new ApiError(400, "Add at least one milestone.");
  }
  if (body.milestones.length > MAX_MILESTONES) {
    throw new ApiError(400, `A service can have at most ${MAX_MILESTONES} milestones.`);
  }
  const milestones: ListingMilestone[] = body.milestones.map((raw, index) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const label = `Milestone ${index + 1}`;
    const amount = Math.round(Number(item.amount) * 100) / 100;
    const days = Math.round(Number(item.days));
    if (!Number.isFinite(amount) || amount < 1) {
      throw new ApiError(400, `${label}: amount must be at least R1.`);
    }
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      throw new ApiError(400, `${label}: days must be between 1 and 365.`);
    }
    return {
      title: text(item.title, `${label} title`, 1, 120),
      description: typeof item.description === "string" ? item.description.trim().slice(0, 1000) : "",
      amount,
      days,
    };
  });
  const price = milestones.reduce((total: number, m: ListingMilestone) => total + m.amount, 0);
  if (price < MIN_SERVICE_PRICE) {
    throw new ApiError(400, `A service must cost at least R${MIN_SERVICE_PRICE} in total.`);
  }
  if (price > MAX_SERVICE_PRICE) throw new ApiError(400, "A service can be at most R1,000,000.");

  return {
    title: text(body.title, "Title", 5, 120),
    description: text(body.description, "Description", 30, 5000),
    category: text(body.category, "Category", 1, 60),
    tags,
    milestones,
  };
};
