import { createClerkClient } from "@clerk/backend";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../../database/client.js";
import {
  accounts,
  agency_earning,
  agency_metadata,
  client_metadata,
  client_spents,
  contracts,
  conversation_participants,
  freelancer_earning,
  freelancer_metadata,
  messages,
  reviews,
} from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import { redis } from "../../config/redis.js";
import { env } from "../../config/env.js";
import {
  ACCOUNT_AUTH_CACHE_TTL_SECONDS,
  getAccountAuthCacheKey,
} from "../../config/constants.js";

export type ClientType = "INDIVIDUAL" | "BUSINESS";

/** Company fields are null for INDIVIDUAL clients. */
export interface ClientCompanyFields {
  professionalRole: string | null;
  companyName: string | null;
  companyWebsite: string | null;
  companySize: string | null;
  industry: string | null;
  companyDescription: string | null;
}

export interface SaveClientProfileInput extends ClientCompanyFields {
  userId: string;
  clientType: ClientType;
}

export interface ClientMetadataData extends ClientCompanyFields {
  clientType: ClientType;
  joinedAt: Date | null;
  identityVerified: boolean;
  paymentMethodVerified: boolean;
}

export interface ClientProfileData extends ClientMetadataData {
  isOnboarded: true;
}

export const getClientProfile = async (
  userId: string,
): Promise<ClientMetadataData | null> => {
  const [profile] = await db
    .select({
      clientType: client_metadata.client_type,
      professionalRole: client_metadata.role,
      companyName: client_metadata.company_name,
      companyWebsite: client_metadata.company_website,
      companySize: client_metadata.company_size,
      industry: client_metadata.industry,
      companyDescription: client_metadata.company_description,
      joinedAt: client_metadata.created_at,
      identityVerified: accounts.identityVerified,
      paymentMethodVerified: accounts.paymentMethodVerified,
    })
    .from(client_metadata)
    .innerJoin(
      accounts,
      and(
        eq(accounts.auth_id, client_metadata.auth_id),
        eq(accounts.role, "CLIENT"),
      ),
    )
    .where(eq(client_metadata.auth_id, userId))
    .limit(1);

  if (!profile) return null;

  return {
    ...profile,
    clientType: profile.clientType as ClientType,
    identityVerified: profile.identityVerified === true,
    paymentMethodVerified: profile.paymentMethodVerified === true,
  };
};

export const saveClientProfile = async (
  input: SaveClientProfileInput,
): Promise<ClientProfileData> => {
  const now = new Date();

  const profile: any = await db.transaction(async (transaction) => {
    const [account] = await transaction
      .update(accounts)
      .set({
        isOnboardingComplete: true,
        updated_at: now,
      })
      .where(
        and(eq(accounts.auth_id, input.userId), eq(accounts.role, "CLIENT")),
      )
      .returning({
        id: accounts.id,
        identityVerified: accounts.identityVerified,
        paymentMethodVerified: accounts.paymentMethodVerified,
      });

    if (!account) {
      throw new ApiError(404, "Client account not found.");
    }

    const [savedProfile] = await transaction
      .insert(client_metadata)
      .values({
        auth_id: input.userId,
        client_type: input.clientType,
        role: input.professionalRole,
        company_name: input.companyName,
        company_website: input.companyWebsite,
        company_size: input.companySize,
        industry: input.industry,
        company_description: input.companyDescription,
        created_at: now,
        updated_at: now,
      })
      .onConflictDoUpdate({
        target: client_metadata.auth_id,
        set: {
          client_type: input.clientType,
          role: input.professionalRole,
          company_name: input.companyName,
          company_website: input.companyWebsite,
          company_size: input.companySize,
          industry: input.industry,
          company_description: input.companyDescription,
          updated_at: now,
        },
      })
      .returning({
        clientType: client_metadata.client_type,
        professionalRole: client_metadata.role,
        companyName: client_metadata.company_name,
        companyWebsite: client_metadata.company_website,
        companySize: client_metadata.company_size,
        industry: client_metadata.industry,
        companyDescription: client_metadata.company_description,
        joinedAt: client_metadata?.created_at,
      });

    if (!savedProfile) {
      throw new ApiError(500, "Client profile could not be saved.");
    }

    return {
      ...savedProfile,
      identityVerified: account.identityVerified === true,
      paymentMethodVerified: account.paymentMethodVerified === true,
    };
  });

  await redis.setEx(
    getAccountAuthCacheKey(input.userId, "client"),
    ACCOUNT_AUTH_CACHE_TTL_SECONDS,
    JSON.stringify({
      userId: input.userId,
      role: "client",
      accountExists: true,
      isOnboarded: true,
      suspended: false,
    }),
  );

  return {
    ...profile,
    isOnboarded: true,
  };
};

export interface ClientHiringOverview {
  totalSpent: number;
  completedContracts: number;
  rating: number;
  activeContracts: number;
  totalHires: number;
  averageResponseDays: number | null;
}

export const getClientHiringOverview = async (
  clientId: string,
): Promise<ClientHiringOverview> => {
  const [spend] = await db
    .select({
      totalSpent: client_spents.total_spent,
      completedContracts: client_spents.completed_contracts,
      ongoingContracts: client_spents.ongoing_contracts,
      rating: client_spents.rating,
    })
    .from(client_spents)
    .where(eq(client_spents.client_id, clientId))
    .limit(1);

  const responseResult = await db.execute<{ avg_seconds: number | null }>(sql`
    with client_messages as (
      select
        m.sender_id,
        m.created_at,
        lag(m.sender_id) over (partition by m.conversation_id order by m.created_at) as prev_sender_id,
        lag(m.created_at) over (partition by m.conversation_id order by m.created_at) as prev_created_at
      from ${messages} m
      where m.message_type = 'USER'
        and m.conversation_id in (
          select conversation_id from ${conversation_participants}
          where account_id = ${clientId}
        )
    )
    select avg(extract(epoch from (created_at - prev_created_at))) as avg_seconds
    from client_messages
    where sender_id = ${clientId}
      and prev_sender_id is not null
      and prev_sender_id <> ${clientId}
  `);
  const averageResponseSeconds = responseResult.rows[0]?.avg_seconds ?? null;

  const totalHires =
    (spend?.completedContracts ?? 0) + (spend?.ongoingContracts ?? 0);
  return {
    totalSpent: Number(spend?.totalSpent ?? 0),
    completedContracts: spend?.completedContracts ?? 0,
    rating: Number(spend?.rating ?? 0),
    activeContracts: spend?.ongoingContracts ?? 0,
    totalHires,
    averageResponseDays:
      averageResponseSeconds != null
        ? Number(averageResponseSeconds) / 86400
        : null,
  };
};

export interface ClientCompletedContract {
  id: string;
  title: string;
  talent: string;
  budget: number;
  completedAt: string | null;
  clientReview: { rating: number; text: string } | null;
  talentReview: { rating: number; text: string } | null;
}

export const getClientCompletedContracts = async (
  clientId: string,
): Promise<ClientCompletedContract[]> => {
  const rows = await db
    .select({
      id: contracts.id,
      title: contracts.title,
      totalAmount: contracts.total_amount,
      completedAt: contracts.completed_at,
      freelancerId: contracts.freelancer_id,
      agencyId: contracts.agency_id,
    })
    .from(contracts)
    .where(
      and(eq(contracts.client_id, clientId), eq(contracts.status, "COMPLETED")),
    )
    .orderBy(desc(contracts.completed_at));

  if (rows.length === 0) return [];

  const contractIds = rows.map((row) => row.id);
  const reviewRows = await db
    .select({
      contractId: reviews.contract_id,
      reviewerId: reviews.reviewer_id,
      rating: reviews.rating,
      comment: reviews.comment,
    })
    .from(reviews)
    .where(inArray(reviews.contract_id, contractIds));

  const reviewsByContract = new Map<string, typeof reviewRows>();
  for (const review of reviewRows) {
    const list = reviewsByContract.get(review.contractId) ?? [];
    list.push(review);
    reviewsByContract.set(review.contractId, list);
  }

  const freelancerIds = [
    ...new Set(
      rows.map((row) => row.freelancerId).filter((id): id is string => Boolean(id)),
    ),
  ];
  const names = new Map<string, string>();
  if (env.clerkSecretKey && freelancerIds.length) {
    const clerk = createClerkClient({ secretKey: env.clerkSecretKey });
    await Promise.all(
      freelancerIds.map(async (freelancerId) => {
        try {
          const user = await clerk.users.getUser(freelancerId);
          names.set(
            freelancerId,
            [user.firstName, user.lastName].filter(Boolean).join(" ") ||
              "Marketplace user",
          );
        } catch {
          names.set(freelancerId, "Marketplace user");
        }
      }),
    );
  }

  const agencyIds = [
    ...new Set(
      rows.map((row) => row.agencyId).filter((id): id is string => Boolean(id)),
    ),
  ];
  const agencyNames = new Map<string, string>();
  if (agencyIds.length) {
    const agencyRows = await db
      .select({ id: agency_metadata.id, name: agency_metadata.name })
      .from(agency_metadata)
      .where(inArray(agency_metadata.id, agencyIds));
    agencyRows.forEach((row) => agencyNames.set(row.id, row.name ?? "Agency"));
  }

  return rows.map((row) => {
    const contractReviews = reviewsByContract.get(row.id) ?? [];
    const clientReviewRow = contractReviews.find(
      (review) => review.reviewerId === clientId,
    );
    const talentReviewRow = contractReviews.find(
      (review) => review.reviewerId !== clientId,
    );
    const talentName = row.freelancerId
      ? names.get(row.freelancerId) ?? "Marketplace user"
      : row.agencyId
        ? agencyNames.get(row.agencyId) ?? "Agency"
        : "Marketplace user";

    return {
      id: row.id,
      title: row.title,
      talent: talentName,
      budget: Number(row.totalAmount),
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      clientReview: clientReviewRow
        ? { rating: clientReviewRow.rating, text: clientReviewRow.comment }
        : null,
      talentReview: talentReviewRow
        ? { rating: talentReviewRow.rating, text: talentReviewRow.comment }
        : null,
    };
  });
};

export interface MarketplaceSearchResult {
  id: string;
  accountType: "Freelancer" | "Agency";
  name: string;
  title: string;
  location: string;
  verified: boolean;
  skills: string[];
  jobSuccess: number;
  rating: number;
  avatarUrl: string | null;
}

const MARKETPLACE_SEARCH_PAGE_SIZE = 20;
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

export interface MarketplaceSearchPage {
  results: MarketplaceSearchResult[];
  hasMore: boolean;
}

export const searchMarketplace = async (
  query: string,
  type: "all" | "freelancer" | "agency",
  pagination: { limit?: number; offset?: number } = {},
): Promise<MarketplaceSearchPage> => {
  const limit = pagination.limit ?? MARKETPLACE_SEARCH_PAGE_SIZE;
  const offset = pagination.offset ?? 0;
  const normalizedQuery = query.trim().toLowerCase();
  const results: MarketplaceSearchResult[] = [];
  let hasMore = false;

  if (type === "all" || type === "freelancer") {
    const rows = await db
      .select({
        id: freelancer_metadata.id,
        authId: freelancer_metadata.auth_id,
        professionalTitle: freelancer_metadata.professional_title,
        city: freelancer_metadata.city,
        country: freelancer_metadata.country,
        skills: freelancer_metadata.skills,
        identityVerified: accounts.identityVerified,
        rating: freelancer_earning.rating,
        jobSuccessScore: freelancer_earning.job_success_score,
      })
      .from(freelancer_metadata)
      .innerJoin(accounts, eq(accounts.auth_id, freelancer_metadata.auth_id))
      .leftJoin(
        freelancer_earning,
        eq(freelancer_earning.freelancer_id, freelancer_metadata.auth_id),
      )
      .where(isNull(accounts.suspended_at))
      .limit(limit)
      .offset(offset);

    if (rows.length === limit) hasMore = true;

    if (rows.length && env.clerkSecretKey) {
      const clerk = createClerkClient({ secretKey: env.clerkSecretKey });
      const clerkUsers = await Promise.all(
        rows.map(async (row) => {
          try {
            return await clerk.users.getUser(row.authId);
          } catch {
            return null;
          }
        }),
      );

      rows.forEach((row, index) => {
        const user = clerkUsers[index];
        const name = user?.fullName ?? "Freelancer";
        const countryName = row.country
          ? (regionNames.of(row.country) ?? row.country)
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
          accountType: "Freelancer",
          name,
          title: row.professionalTitle || "Freelancer",
          location,
          verified: row.identityVerified === true,
          skills: row.skills,
          jobSuccess: Math.round(Number(row.jobSuccessScore ?? 0)),
          rating: Number(row.rating ?? 0),
          avatarUrl: user?.imageUrl || null,
        });
      });
    }
  }

  if (type === "all" || type === "agency") {
    const rows = await db
      .select({
        id: agency_metadata.id,
        name: agency_metadata.name,
        professionalTitle: agency_metadata.professional_title,
        specialty: agency_metadata.specialty,
        tags: agency_metadata.tags,
        avatarImage: agency_metadata.avatar_image,
        identityVerified: accounts.identityVerified,
        ownerCity: freelancer_metadata.city,
        ownerCountry: freelancer_metadata.country,
        rating: agency_earning.rating,
        jobSuccessScore: agency_earning.job_success_score,
      })
      .from(agency_metadata)
      .innerJoin(accounts, eq(accounts.auth_id, agency_metadata.owner_id))
      .leftJoin(
        freelancer_metadata,
        eq(freelancer_metadata.auth_id, agency_metadata.owner_id),
      )
      .leftJoin(agency_earning, eq(agency_earning.agency_id, agency_metadata.id))
      .where(and(eq(agency_metadata.is_onboarded, true), isNull(accounts.suspended_at)))
      .limit(limit)
      .offset(offset);

    if (rows.length === limit) hasMore = true;

    for (const row of rows) {
      const title = row.professionalTitle || row.specialty;
      const ownerCountryName = row.ownerCountry
        ? (regionNames.of(row.ownerCountry) ?? row.ownerCountry)
        : null;
      const location = [row.ownerCity, ownerCountryName]
        .filter(Boolean)
        .join(", ");
      const searchable = [row.name, title, row.specialty, location, ...row.tags]
        .join(" ")
        .toLowerCase();
      if (normalizedQuery && !searchable.includes(normalizedQuery)) continue;

      results.push({
        id: row.id,
        accountType: "Agency",
        name: row.name,
        title,
        location,
        verified: row.identityVerified === true,
        skills: row.tags,
        jobSuccess: Math.round(Number(row.jobSuccessScore ?? 0)),
        rating: Number(row.rating ?? 0),
        avatarUrl: row.avatarImage?.url ?? null,
      });
    }
  }

  return { results, hasMore };
};
