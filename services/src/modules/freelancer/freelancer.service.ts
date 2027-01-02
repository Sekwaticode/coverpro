import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "../../database/client.js";
import {
  accounts,
  client_metadata,
  contracts,
  earning_history,
  freelancer_earning,
  freelancer_metadata,
  freelancer_portfolios,
  job_posts,
  reviews,
} from "../../database/schema.js";
import {
  FreelancerProfileData,
  PortfolioData,
  SaveFreelancerProfileInput,
} from "./@types.js";
import { getAgencyIdentityForMember } from "../agency/agency.service.js";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/api-error.js";
import { getPublicUsers } from "../../utils/public-users.js";
import { keepOwnImage, type StoredImage } from "../../utils/profile-input.js";
import { imageKit } from "../../config/imageKit.js";
import { randomUUID } from "crypto";
import { redis } from "../../config/redis.js";
import {
  ACCOUNT_AUTH_CACHE_TTL_SECONDS,
  getAccountAuthCacheKey,
} from "../../config/constants.js";
import { createClerkClient } from "@clerk/backend";

export const getJSSContribution = (rating: number): number => {
  const r = Math.round(rating);
  if (r >= 5) return 100;
  if (r === 4) return 90;
  if (r === 3) return 75;
  if (r === 2) return 60;
  if (r === 1) return 50;
  return 0;
};

export const getFreelancerProfile = async (
  userId: string,
): Promise<FreelancerProfileData | null> => {
  const [result] = await db
    .select()
    .from(freelancer_metadata)
    .innerJoin(
      accounts,
      and(
        eq(accounts.auth_id, freelancer_metadata.auth_id),
        eq(accounts.role, "FREELANCER"),
      ),
    )
    .where(eq(freelancer_metadata.auth_id, userId))
    .limit(1);

  if (!result) return null;

  const profile = result.freelancer_metadata;

  const portfolios = await db
    .select()
    .from(freelancer_portfolios)
    .where(eq(freelancer_portfolios.freelancer_id, profile.id));

  const [earningStats] = await db
    .select({
      totalEarning: freelancer_earning.total_earning,
      completedJobs: freelancer_earning.completed_jobs,
      ongoingJobs: freelancer_earning.ongoing_jobs,
      reviewCount: freelancer_earning.review_count,
      jobSuccessScore: freelancer_earning.job_success_score,
      rating: freelancer_earning.rating,
    })
    .from(freelancer_earning)
    .where(eq(freelancer_earning.freelancer_id, userId))
    .limit(1);

  const userContracts = await db
    .select({
      contract: contracts,
      companyName: client_metadata.company_name,
      skills: job_posts.skills,
    })
    .from(contracts)
    .innerJoin(
      client_metadata,
      eq(contracts.client_id, client_metadata.auth_id),
    )
    .leftJoin(job_posts, eq(contracts.job_id, job_posts.id))
    .where(
      and(
        eq(contracts.freelancer_id, userId),
        inArray(contracts.status, ["ACTIVE", "COMPLETED"]),
      ),
    )
    .orderBy(desc(contracts.updated_at));

  const workHistory = await Promise.all(
    userContracts.map(async ({ contract, companyName, skills }) => {
      const contractReviews = await db
        .select({
          reviewerId: reviews.reviewer_id,
          revieweeId: reviews.reviewee_id,
          rating: reviews.rating,
          comment: reviews.comment,
          createdAt: reviews.created_at,
        })
        .from(reviews)
        .where(eq(reviews.contract_id, contract.id));

      const clientReview = contractReviews.find(
        (r) => r.reviewerId === contract.client_id,
      );
      const freelancerReview = contractReviews.find(
        (r) => r.reviewerId === userId,
      );

      return {
        id: contract.id,
        title: contract.title,
        client: companyName || "Client",
        status: contract.status as "ACTIVE" | "COMPLETED",
        completed: contract.status === "COMPLETED" ? contract.updated_at : null,
        created_at: contract.created_at,
        amount: Number(contract.total_amount),
        rating: clientReview ? Number(clientReview.rating) : null,
        review: clientReview ? clientReview.comment : null,
        clientHasReviewed: Boolean(clientReview),
        freelancerHasReviewed: Boolean(freelancerReview),
        skills: skills ?? [],
      };
    }),
  );

  const revealedReviews = workHistory.filter(
    (item) =>
      item.status === "COMPLETED" &&
      item.clientHasReviewed &&
      item.freelancerHasReviewed &&
      item.rating !== null,
  );

  const revealedRatingSum = revealedReviews.reduce(
    (sum, item) => sum + (item.rating ?? 0),
    0,
  );

  const revealedRatingAverage =
    revealedReviews.length > 0
      ? Number((revealedRatingSum / revealedReviews.length).toFixed(1))
      : null;

  const totalJssPoints = revealedReviews.reduce(
    (sum, item) => sum + getJSSContribution(item.rating ?? 0),
    0,
  );

  const calculatedJssScore =
    revealedReviews.length > 0
      ? Number((totalJssPoints / revealedReviews.length).toFixed(2))
      : 0;

  const agency = await getAgencyIdentityForMember(userId);

  return {
    ...profile,
    identityVerified: result.accounts.identityVerified === true,
    joined_at: profile.created_at,
    portfolios,
    agency,
    stats: {
      totalEarning: Number(earningStats?.totalEarning ?? 0),
      completedJobs: Number(
        earningStats?.completedJobs ??
          workHistory.filter((j) => j.status === "COMPLETED").length,
      ),
      ongoingJobs: Number(
        earningStats?.ongoingJobs ??
          workHistory.filter((j) => j.status === "ACTIVE").length,
      ),
      reviewCount: revealedReviews.length,
      jobSuccessScore: calculatedJssScore,
      rating: revealedRatingAverage,
    },
    workHistory,
  };
};

const MONTHLY_EARNINGS_SPAN = 7;

export const getFreelancerMonthlyEarnings = async (userId: string) => {
  const [earningsCheck] = await db
    .select({ hasEarnings: sql<boolean>`count(*) > 0` })
    .from(earning_history)
    .where(eq(earning_history.freelancer_id, userId));
  const hasEarnings = earningsCheck?.hasEarnings ?? false;

  if (!hasEarnings) {
    return {
      hasEarnings: false,
      currentMonthTotal: 0,
      previousMonthTotal: 0,
      series: [] as Array<{ month: string; total: number }>,
    };
  }

  const spanStart = new Date();
  spanStart.setUTCDate(1);
  spanStart.setUTCHours(0, 0, 0, 0);
  spanStart.setUTCMonth(spanStart.getUTCMonth() - (MONTHLY_EARNINGS_SPAN - 1));

  const rows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${earning_history.created_at}), 'YYYY-MM')`,
      total: sql<string>`sum(${earning_history.amount} - ${earning_history.platform_fee_amount} - ${earning_history.escrow_fee_amount})`,
    })
    .from(earning_history)
    .where(
      and(
        eq(earning_history.freelancer_id, userId),
        gte(earning_history.created_at, spanStart),
      ),
    )
    .groupBy(sql`date_trunc('month', ${earning_history.created_at})`)
    .orderBy(sql`date_trunc('month', ${earning_history.created_at})`);

  const totalsByMonth = new Map(
    rows.map((row) => [row.month, Number(row.total)]),
  );

  const series = Array.from({ length: MONTHLY_EARNINGS_SPAN }, (_, index) => {
    const date = new Date(spanStart);
    date.setUTCMonth(date.getUTCMonth() + index);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return { month: key, total: totalsByMonth.get(key) ?? 0 };
  });

  return {
    hasEarnings: true,
    currentMonthTotal: series.at(-1)?.total ?? 0,
    previousMonthTotal: series.at(-2)?.total ?? 0,
    series,
  };
};

const RECENT_EARNINGS_LIMIT = 20;

export const getFreelancerEarningsOverview = async (userId: string) => {
  const rows = await db
    .select({
      id: earning_history.id,
      amount: earning_history.amount,
      // CoverPro's fee plus TradeSafe's: everything taken off what the client paid.
      feeAmount: sql<string>`${earning_history.platform_fee_amount} + ${earning_history.escrow_fee_amount}`,
      createdAt: earning_history.created_at,
      contractTitle: contracts.title,
      clientCompany: client_metadata.company_name,
    })
    .from(earning_history)
    .innerJoin(contracts, eq(earning_history.contract_id, contracts.id))
    .leftJoin(client_metadata, eq(contracts.client_id, client_metadata.auth_id))
    .where(eq(earning_history.freelancer_id, userId))
    .orderBy(desc(earning_history.created_at));

  let lifetime = 0;
  let totalFees = 0;
  // TradeSafe pays each milestone to the bank account in the payout details.
  const earnings = rows.map((row) => {
    const grossAmount = Number(row.amount);
    const feeAmount = Number(row.feeAmount);
    const amount = Math.round((grossAmount - feeAmount) * 100) / 100;
    lifetime += amount;
    totalFees += feeAmount;
    return {
      id: row.id,
      title: row.contractTitle,
      client: row.clientCompany ?? "Client",
      grossAmount,
      feeAmount,
      amount,
      date: row.createdAt,
    };
  });

  return {
    lifetime: Math.round(lifetime * 100) / 100,
    totalFees: Math.round(totalFees * 100) / 100,
    recentEarnings: earnings.slice(0, RECENT_EARNINGS_LIMIT),
  };
};

export type EarningsCertificateWindow = {
  label: string;
  total: number;
};

export type EarningsCertificateData = {
  freelancerName: string;
  professionalTitle: string;
  profileUrl: string;
  location: string;
  activeSince: Date;
  issuedAt: Date;
  windows: EarningsCertificateWindow[];
};

const ROLLING_WINDOW_DAYS = [30, 90, 180, 365] as const;
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

export const getFreelancerEarningsCertificateData = async (
  userId: string,
): Promise<EarningsCertificateData> => {
  if (!env.clerkSecretKey) {
    throw new ApiError(503, "Earnings certificates are not configured.");
  }

  const [account] = await db
    .select({
      professionalTitle: freelancer_metadata.professional_title,
      country: freelancer_metadata.country,
      city: freelancer_metadata.city,
      activeSince: freelancer_metadata.created_at,
      profileId: freelancer_metadata.id,
    })
    .from(accounts)
    .innerJoin(
      freelancer_metadata,
      eq(freelancer_metadata.auth_id, accounts.auth_id),
    )
    .where(and(eq(accounts.auth_id, userId), eq(accounts.role, "FREELANCER")))
    .limit(1);

  if (!account) throw new ApiError(404, "Freelancer profile not found.");

  const user = await createClerkClient({
    secretKey: env.clerkSecretKey,
  }).users.getUser(userId);
  const freelancerName = user.fullName ?? "Freelancer";

  const rows = await db
    .select({
      amount: earning_history.amount,
      // CoverPro's fee plus TradeSafe's: everything taken off what the client paid.
      platformFeeAmount: sql<string>`${earning_history.platform_fee_amount} + ${earning_history.escrow_fee_amount}`,
      createdAt: earning_history.created_at,
    })
    .from(earning_history)
    .where(eq(earning_history.freelancer_id, userId));

  const now = new Date();

  const windows = ROLLING_WINDOW_DAYS.map((days) => {
    const sinceDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const total = rows.reduce((sum, row) => {
      if (row.createdAt < sinceDate) return sum;
      return sum + (Number(row.amount) - Number(row.platformFeeAmount));
    }, 0);
    return {
      label: `Last ${days} days`,
      total: Math.round(total * 100) / 100,
    };
  });

  const countryName = account.country
    ? (regionNames.of(account.country) ?? account.country)
    : null;

  return {
    freelancerName,
    professionalTitle: account.professionalTitle,
    profileUrl: `${env.landingPage ?? "https://www.coverpro.co.za"}/talent/${account.profileId}`,
    location:
      [account.city, countryName].filter(Boolean).join(", ") || "Not specified",
    activeSince: account.activeSince ?? now,
    issuedAt: now,
    windows,
  };
};

const uploadPortfolioImages = async (
  userId: string,
  portfolios: PortfolioData[],
  ownImages: StoredImage[],
) => {
  if (!env.imageKitPrivateKey) {
    throw new ApiError(503, "Portfolio image uploads are not configured.");
  }

  const uploadedFileIds: string[] = [];
  const uploadedPortfolios: PortfolioData[] = [];

  try {
    for (const portfolio of portfolios) {
      if (!portfolio.cover_image.url.startsWith("data:image/")) {
        uploadedPortfolios.push({
          ...portfolio,
          cover_image: keepOwnImage(portfolio.cover_image.imageId, ownImages),
        });
        continue;
      }

      const upload = await imageKit.files.upload({
        file: portfolio.cover_image.url,
        fileName: `portfolio-${randomUUID()}`,
        folder: `/onemarketplace/freelancer-portfolios/${userId}`,
      });

      if (!upload.fileId || !upload.url) {
        throw new ApiError(502, "Portfolio image upload failed.");
      }

      uploadedFileIds.push(upload.fileId);
      uploadedPortfolios.push({
        ...portfolio,
        cover_image: { imageId: upload.fileId, url: upload.url },
      });
    }

    return { uploadedPortfolios, uploadedFileIds };
  } catch (error) {
    await Promise.allSettled(
      uploadedFileIds.map((fileId) => imageKit.files.delete(fileId)),
    );
    throw error;
  }
};

export const saveFreelancerProfile = async (
  input: SaveFreelancerProfileInput,
): Promise<FreelancerProfileData> => {
  const existingImages = await db
    .select({ cover_image: freelancer_portfolios.cover_image })
    .from(freelancer_portfolios)
    .innerJoin(
      freelancer_metadata,
      eq(freelancer_portfolios.freelancer_id, freelancer_metadata.id),
    )
    .where(eq(freelancer_metadata.auth_id, input.userId));

  const { uploadedPortfolios, uploadedFileIds } = await uploadPortfolioImages(
    input.userId,
    input.portfolios,
    existingImages.map(({ cover_image }) => cover_image),
  );

  let profile: FreelancerProfileData;

  try {
    profile = await db.transaction(async (transaction) => {
      const [account] = await transaction
        .update(accounts)
        .set({ isOnboardingComplete: true })
        .where(
          and(
            eq(accounts.auth_id, input.userId),
            eq(accounts.role, "FREELANCER"),
          ),
        )
        .returning();

      if (!account) throw new ApiError(404, "Freelancer account not found.");

      let country = input.country;
      let city = input.city;

      if (account.identityVerified) {
        const [existingMetadata] = await transaction
          .select({
            country: freelancer_metadata.country,
            city: freelancer_metadata.city,
          })
          .from(freelancer_metadata)
          .where(eq(freelancer_metadata.auth_id, input.userId));

        if (existingMetadata) {
          country = existingMetadata.country;
          city = existingMetadata.city;
        }
      }

      const metadataValues = {
        professional_title: input.professional_title,
        professional_description: input.professional_description,
        hourly_rate: input.hourly_rate,
        country,
        city,
        availability_status: input.availability_status,
        weekly_availability: input.weekly_availability,
        experience_level: input.experience_level,
        skills: input.skills,
        languages: input.languages,
      };

      const [metadata] = await transaction
        .insert(freelancer_metadata)
        .values({
          auth_id: input.userId,
          ...metadataValues,
        })
        .onConflictDoUpdate({
          target: freelancer_metadata.auth_id,
          set: metadataValues,
        })
        .returning();

      if (!metadata) {
        throw new ApiError(500, "Freelancer profile could not be saved.");
      }

      await transaction
        .delete(freelancer_portfolios)
        .where(eq(freelancer_portfolios.freelancer_id, metadata.id));

      const portfolios = await transaction
        .insert(freelancer_portfolios)
        .values(
          uploadedPortfolios.map((portfolio) => ({
            freelancer_id: metadata.id,
            ...portfolio,
          })),
        )
        .returning();

      return {
        professional_title: metadata.professional_title,
        professional_description: metadata.professional_description,
        hourly_rate: metadata.hourly_rate,
        country: metadata.country,
        city: metadata.city,
        availability_status: metadata.availability_status,
        weekly_availability: metadata.weekly_availability,
        experience_level: metadata.experience_level,
        skills: metadata.skills,
        languages: metadata.languages,
        portfolios,
        identityVerified: account.identityVerified === true,
        joined_at: metadata.created_at,
      };
    });
  } catch (error) {
    await Promise.allSettled(
      uploadedFileIds.map((fileId) => imageKit.files.delete(fileId)),
    );
    throw error;
  }

  const retainedImageIds = new Set(
    uploadedPortfolios.map(({ cover_image }) => cover_image.imageId),
  );

  await Promise.allSettled(
    existingImages
      .map(({ cover_image }) => cover_image.imageId)
      .filter((fileId) => fileId && !retainedImageIds.has(fileId))
      .map((fileId) => imageKit.files.delete(fileId)),
  );

  await redis.setEx(
    getAccountAuthCacheKey(input.userId, "freelancer"),
    ACCOUNT_AUTH_CACHE_TTL_SECONDS,
    JSON.stringify({
      userId: input.userId,
      role: "freelancer",
      accountExists: true,
      isOnboarded: true,
      suspended: false,
    }),
  );

  return profile;
};

export const getPublicFreelancerProfile = async (profileId: string) => {
  const [freelancer] = await db
    .select({ userId: freelancer_metadata.auth_id })
    .from(freelancer_metadata)
    .innerJoin(accounts, eq(accounts.auth_id, freelancer_metadata.auth_id))
    .where(and(eq(freelancer_metadata.id, profileId), isNull(accounts.suspended_at)))
    .limit(1);
  if (!freelancer) return null;

  const profile = await getFreelancerProfile(freelancer.userId);
  if (!profile) return null;

  let user;
  try {
    user = await createClerkClient({
      secretKey: env.clerkSecretKey,
    }).users.getUser(freelancer.userId);
  } catch {
    return null;
  }
  const { auth_id: _authId, ...publicProfile } =
    profile as FreelancerProfileData & {
      auth_id?: string;
    };

  return {
    ...publicProfile,
    id: profileId,
    name: user.fullName ?? "Freelancer",
    avatarUrl: user.imageUrl || null,
  };
};

export interface PublicTalentSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  title: string;
  location: string;
  verified: boolean;
  active: boolean;
  jobSuccess: number;
  completedProjects: number;
  rating: number;
  reviews: number;
  hourlyRate: number;
  skills: string[];
  summary: string;
}

export interface PublicTalentSearchFilters {
  query?: string;
  verifiedOnly?: boolean;
  availableOnly?: boolean;
  minRating?: number;
  minSuccess?: number;
  minRate?: number;
  maxRate?: number;
  sort?: "recommended" | "rating" | "success" | "projects" | "rate-low";
}

export interface PublicTalentSearchPage {
  results: PublicTalentSummary[];
  hasMore: boolean;
}

const PUBLIC_TALENT_PAGE_SIZE = 20;
const publicTalentRegionNames = new Intl.DisplayNames(["en"], {
  type: "region",
});

export const searchPublicFreelancers = async (
  filters: PublicTalentSearchFilters,
  pagination: { limit?: number; offset?: number } = {},
): Promise<PublicTalentSearchPage> => {
  const limit = pagination.limit ?? PUBLIC_TALENT_PAGE_SIZE;
  const offset = pagination.offset ?? 0;
  const normalizedQuery = (filters.query ?? "").trim().toLowerCase();

  const conditions = [isNull(accounts.suspended_at)];
  if (filters.verifiedOnly) conditions.push(eq(accounts.identityVerified, true));
  if (filters.availableOnly) {
    conditions.push(eq(freelancer_metadata.availability_status, "AVAILABLE"));
  }
  if (filters.minRating) {
    conditions.push(gte(freelancer_earning.rating, String(filters.minRating)));
  }
  if (filters.minSuccess) {
    conditions.push(
      gte(freelancer_earning.job_success_score, String(filters.minSuccess)),
    );
  }
  if (filters.minRate) {
    conditions.push(
      gte(freelancer_metadata.hourly_rate, String(filters.minRate)),
    );
  }
  if (filters.maxRate) {
    conditions.push(
      lte(freelancer_metadata.hourly_rate, String(filters.maxRate)),
    );
  }

  const orderBy = (() => {
    switch (filters.sort) {
      case "rating":
        return desc(freelancer_earning.rating);
      case "success":
        return desc(freelancer_earning.job_success_score);
      case "projects":
        return desc(freelancer_earning.completed_jobs);
      case "rate-low":
        return asc(freelancer_metadata.hourly_rate);
      default:
        return desc(
          sql`${freelancer_earning.rating} * ${freelancer_earning.job_success_score}`,
        );
    }
  })();

  const rows = await db
    .select({
      id: freelancer_metadata.id,
      authId: freelancer_metadata.auth_id,
      professionalTitle: freelancer_metadata.professional_title,
      professionalDescription: freelancer_metadata.professional_description,
      hourlyRate: freelancer_metadata.hourly_rate,
      city: freelancer_metadata.city,
      country: freelancer_metadata.country,
      skills: freelancer_metadata.skills,
      availabilityStatus: freelancer_metadata.availability_status,
      identityVerified: accounts.identityVerified,
      rating: freelancer_earning.rating,
      jobSuccessScore: freelancer_earning.job_success_score,
      completedJobs: freelancer_earning.completed_jobs,
      reviewCount: freelancer_earning.review_count,
    })
    .from(freelancer_metadata)
    .innerJoin(accounts, eq(accounts.auth_id, freelancer_metadata.auth_id))
    .leftJoin(
      freelancer_earning,
      eq(freelancer_earning.freelancer_id, freelancer_metadata.auth_id),
    )
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(orderBy)
    .limit(limit)
    .offset(offset);

  const hasMore = rows.length === limit;
  if (!rows.length || !env.clerkSecretKey) return { results: [], hasMore: false };

  const users = await getPublicUsers(rows.map((row) => row.authId));

  const results: PublicTalentSummary[] = [];
  rows.forEach((row) => {
    const user = users.get(row.authId);
    const name = user?.fullName ?? "Freelancer";
    const countryName = row.country
      ? (publicTalentRegionNames.of(row.country) ?? row.country)
      : null;
    const location =
      [row.city, countryName].filter(Boolean).join(", ") ||
      "Location unavailable";
    const searchable = [name, row.professionalTitle, location, ...row.skills]
      .join(" ")
      .toLowerCase();
    if (normalizedQuery && !searchable.includes(normalizedQuery)) return;

    results.push({
      id: row.id,
      name,
      avatarUrl: user?.imageUrl || null,
      title: row.professionalTitle || "Freelancer",
      location,
      verified: row.identityVerified === true,
      active: row.availabilityStatus === "AVAILABLE",
      jobSuccess: Math.round(Number(row.jobSuccessScore ?? 0)),
      completedProjects: Number(row.completedJobs ?? 0),
      rating: Number(row.rating ?? 0),
      reviews: Number(row.reviewCount ?? 0),
      hourlyRate: Number(row.hourlyRate),
      skills: row.skills,
      summary: row.professionalDescription,
    });
  });

  return { results, hasMore };
};
