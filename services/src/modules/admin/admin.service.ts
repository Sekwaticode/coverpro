import { createClerkClient } from "@clerk/backend";
import { desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "../../database/client.js";
import { redis } from "../../config/redis.js";
import { getNats } from "../../config/nats.js";
import { env } from "../../config/env.js";
import {
  accounts,
  agency_metadata,
  client_metadata,
  contract_milestones,
  contracts,
  earning_history,
  service_listings,
} from "../../database/schema.js";

export interface Pagination {
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  results: T[];
  hasMore: boolean;
}

const clerkNames = async (authIds: string[]) => {
  const unique = [...new Set(authIds)];
  const names = new Map<
    string,
    { name: string; avatarUrl: string | null; email: string | null }
  >();
  if (!unique.length || !env.clerkSecretKey) return names;

  const clerk = createClerkClient({ secretKey: env.clerkSecretKey });
  await Promise.all(
    unique.map(async (authId) => {
      try {
        const user = await clerk.users.getUser(authId);
        names.set(authId, {
          name:
            [user.firstName, user.lastName].filter(Boolean).join(" ") ||
            user.emailAddresses[0]?.emailAddress ||
            "Unknown",
          avatarUrl: user.imageUrl || null,
          email: user.emailAddresses[0]?.emailAddress ?? null,
        });
      } catch {
        names.set(authId, { name: "Unknown", avatarUrl: null, email: null });
      }
    }),
  );
  return names;
};

const mergePages = <T extends { createdAt: Date | null }>(
  sources: T[][],
  { limit, offset }: Pagination,
): PaginatedResult<T> => {
  const merged = sources
    .flat()
    .filter((item): item is T & { createdAt: Date } => Boolean(item.createdAt))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return {
    results: merged.slice(offset, offset + limit),
    hasMore: merged.length > offset + limit,
  };
};

export const getAdminOverviewActivity = async (pagination: Pagination) => {
  const fetchLimit = pagination.offset + pagination.limit;

  const [recentAccounts, recentAgencies, recentListings, recentContracts] = await Promise.all([
    db
      .select({ id: accounts.id, role: accounts.role, createdAt: accounts.created_at })
      .from(accounts)
      .orderBy(desc(accounts.created_at))
      .limit(fetchLimit),
    db
      .select({
        id: agency_metadata.id,
        name: agency_metadata.name,
        createdAt: agency_metadata.created_at,
      })
      .from(agency_metadata)
      .orderBy(desc(agency_metadata.created_at))
      .limit(fetchLimit),
    db
      .select({
        id: service_listings.id,
        title: service_listings.title,
        createdAt: service_listings.created_at,
      })
      .from(service_listings)
      .orderBy(desc(service_listings.created_at))
      .limit(fetchLimit),
    db
      .select({ id: contracts.id, title: contracts.title, createdAt: contracts.created_at })
      .from(contracts)
      .orderBy(desc(contracts.created_at))
      .limit(fetchLimit),
  ]);

  return mergePages(
    [
      recentAccounts.map((row) => ({
        type: row.role === "FREELANCER" ? "Pro joined" : "Client joined",
        id: row.id,
        title: row.role === "FREELANCER" ? "New pro account" : "New client account",
        createdAt: row.createdAt,
      })),
      recentAgencies.map((row) => ({
        type: "Company created",
        id: row.id,
        title: row.name,
        createdAt: row.createdAt,
      })),
      recentListings.map((row) => ({
        type: "Service published",
        id: row.id,
        title: row.title,
        createdAt: row.createdAt,
      })),
      recentContracts.map((row) => ({
        type: "Contract created",
        id: row.id,
        title: row.title,
        createdAt: row.createdAt,
      })),
    ],
    pagination,
  );
};

export const getAdminAccounts = async (pagination: Pagination) => {
  const fetchLimit = pagination.offset + pagination.limit;

  const [personalRows, agencyRows] = await Promise.all([
    db
      .select({
        authId: accounts.auth_id,
        role: accounts.role,
        email: accounts.email,
        identityVerified: accounts.identityVerified,
        paymentMethodVerified: accounts.paymentMethodVerified,
        isOnboardingComplete: accounts.isOnboardingComplete,
        suspendedAt: accounts.suspended_at,
        suspendedReason: accounts.suspended_reason,
        deletedAt: accounts.deleted_at,
        createdAt: accounts.created_at,
        companyName: client_metadata.company_name,
      })
      .from(accounts)
      .leftJoin(client_metadata, eq(client_metadata.auth_id, accounts.auth_id))
      .orderBy(desc(accounts.created_at))
      .limit(fetchLimit),
    db
      .select({
        id: agency_metadata.id,
        name: agency_metadata.name,
        avatarImage: agency_metadata.avatar_image,
        ownerId: agency_metadata.owner_id,
        isOnboarded: agency_metadata.is_onboarded,
        createdAt: agency_metadata.created_at,
        ownerEmail: accounts.email,
        ownerIdentityVerified: accounts.identityVerified,
        ownerSuspendedAt: accounts.suspended_at,
      })
      .from(agency_metadata)
      .innerJoin(accounts, eq(accounts.auth_id, agency_metadata.owner_id))
      .orderBy(desc(agency_metadata.created_at))
      .limit(fetchLimit),
  ]);

  const names = await clerkNames(personalRows.map((row) => row.authId));

  const people = personalRows.map((row) => ({
    id: row.authId,
    type: row.role === "FREELANCER" ? "Freelancer" : "Client",
    name:
      row.role === "CLIENT" && row.companyName
        ? row.companyName
        : (names.get(row.authId)?.name ?? row.email),
    avatarUrl: names.get(row.authId)?.avatarUrl ?? null,
    email: row.email,
    verified: row.identityVerified === true,
    paymentVerified: row.paymentMethodVerified === true,
    onboarded: row.isOnboardingComplete === true,
    suspended: Boolean(row.suspendedAt) && !row.deletedAt,
    suspendedReason: row.suspendedReason,
    deleted: Boolean(row.deletedAt),
    createdAt: row.createdAt,
  }));

  const agencies = agencyRows.map((row) => ({
    id: row.id,
    type: "Agency" as const,
    name: row.name,
    avatarUrl: row.avatarImage?.url ?? null,
    email: row.ownerEmail,
    verified: row.ownerIdentityVerified === true,
    paymentVerified: false,
    onboarded: row.isOnboarded === true,
    // An agency is suspended through its owner's account.
    suspended: Boolean(row.ownerSuspendedAt),
    suspendedReason: null,
    deleted: false,
    createdAt: row.createdAt,
  }));

  return mergePages([people, agencies], pagination);
};

export const getAdminContracts = async ({ limit, offset }: Pagination) => {
  const rows = await db
    .select({
      id: contracts.id,
      title: contracts.title,
      status: contracts.status,
      totalAmount: contracts.total_amount,
      clientId: contracts.client_id,
      freelancerId: contracts.freelancer_id,
      agencyId: contracts.agency_id,
      companyName: client_metadata.company_name,
      clientEmail: accounts.email,
      agencyName: agency_metadata.name,
      agencySpecialty: agency_metadata.specialty,
      agencyWebsite: agency_metadata.website,
      createdAt: contracts.created_at,
      updatedAt: contracts.updated_at,
      startedAt: contracts.started_at,
      completedAt: contracts.completed_at,
    })
    .from(contracts)
    .leftJoin(client_metadata, eq(client_metadata.auth_id, contracts.client_id))
    .leftJoin(accounts, eq(accounts.auth_id, contracts.client_id))
    .leftJoin(agency_metadata, eq(agency_metadata.id, contracts.agency_id))
    .orderBy(desc(contracts.created_at))
    .limit(limit)
    .offset(offset);

  const freelancerIds = rows
    .map((row) => row.freelancerId)
    .filter((id): id is string => Boolean(id));
  const names = await clerkNames(freelancerIds);

  const milestoneRows = rows.length
    ? await db
        .select({
          id: contract_milestones.id,
          contractId: contract_milestones.contract_id,
          title: contract_milestones.title,
          amount: contract_milestones.amount,
          dueDate: contract_milestones.due_date,
          position: contract_milestones.position,
          status: contract_milestones.status,
          fundedAt: contract_milestones.funded_at,
          submissionMessage: contract_milestones.submission_message,
          submissionDeliveryLink: contract_milestones.submission_delivery_link,
          completedAt: contract_milestones.completed_at,
        })
        .from(contract_milestones)
        .where(
          inArray(
            contract_milestones.contract_id,
            rows.map((row) => row.id),
          ),
        )
        .orderBy(contract_milestones.position)
    : [];

  const results = rows.map((row) => {
    const freelancer = row.freelancerId ? names.get(row.freelancerId) : undefined;
    return {
      id: row.id,
      title: row.title,
      status: row.status,
      totalAmount: Number(row.totalAmount),
      clientId: row.clientId,
      clientName: row.companyName ?? "Unknown client",
      clientEmail: row.clientEmail,
      talentId: row.agencyId ?? row.freelancerId,
      talentName:
        row.agencyName ??
        (row.freelancerId ? (freelancer?.name ?? "Unknown freelancer") : "Unknown"),
      talentAvatarUrl: row.agencyId ? null : (freelancer?.avatarUrl ?? null),
      talentEmail: row.agencyId ? null : (freelancer?.email ?? null),
      agencySpecialty: row.agencyId ? row.agencySpecialty : null,
      agencyWebsite: row.agencyId ? row.agencyWebsite : null,
      talentKind: row.agencyId ? "Agency" : "Freelancer",
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      startedAt: row.startedAt,
      completedAt: row.completedAt,
      milestones: milestoneRows
        .filter((milestone) => milestone.contractId === row.id)
        .map((milestone) => ({
          ...milestone,
          amount: Number(milestone.amount),
        })),
    };
  });

  return { results, hasMore: rows.length === limit };
};

export const getAdminTransactions = async (pagination: Pagination) => {
  const fetchLimit = pagination.offset + pagination.limit;

  const [escrowed, released] = await Promise.all([
    db
      .select({
        id: contracts.id,
        title: contracts.title,
        amount: contracts.total_amount,
        createdAt: contracts.created_at,
      })
      .from(contracts)
      .where(isNotNull(contracts.tradesafe_transaction_id))
      .orderBy(desc(contracts.created_at))
      .limit(fetchLimit),
    db
      .select({
        id: earning_history.id,
        description: earning_history.description,
        amount: earning_history.amount,
        freelancerId: earning_history.freelancer_id,
        agencyId: earning_history.agency_id,
        createdAt: earning_history.created_at,
      })
      .from(earning_history)
      .orderBy(desc(earning_history.created_at))
      .limit(fetchLimit),
  ]);

  const agencyIds = released.flatMap((row) => row.agencyId ?? []);
  const [agencyNames, names] = await Promise.all([
    agencyIds.length
      ? db
          .select({ id: agency_metadata.id, name: agency_metadata.name })
          .from(agency_metadata)
          .where(inArray(agency_metadata.id, [...new Set(agencyIds)]))
      : Promise.resolve([]),
    clerkNames(released.flatMap((row) => row.freelancerId ?? [])),
  ]);
  const agencyNameById = new Map(agencyNames.map((row) => [row.id, row.name]));

  return mergePages<{
    id: string;
    type: "ESCROW_PAID" | "EARNING";
    description: string;
    party: string;
    amount: number;
    createdAt: Date | null;
  }>(
    [
      escrowed.map((row) => ({
        id: row.id,
        type: "ESCROW_PAID" as const,
        description: row.title,
        party: "Client",
        amount: Number(row.amount),
        createdAt: row.createdAt,
      })),
      released.map((row) => ({
        id: row.id,
        type: "EARNING" as const,
        description: row.description,
        party: row.agencyId
          ? (agencyNameById.get(row.agencyId) ?? "Unknown company")
          : row.freelancerId
            ? (names.get(row.freelancerId)?.name ?? "Unknown pro")
            : "Unknown",
        amount: Number(row.amount),
        createdAt: row.createdAt,
      })),
    ],
    pagination,
  );
};

export const getSystemHealth = async () => {
  const startedAt = Date.now();

  const [redisResult, dbResult, natsResult] = await Promise.allSettled([
    (async () => {
      const start = Date.now();
      await redis.ping();
      return { ok: true, latencyMs: Date.now() - start };
    })(),
    (async () => {
      const start = Date.now();
      await db.execute(sql`SELECT 1`);
      return { ok: true, latencyMs: Date.now() - start };
    })(),
    (async () => {
      const start = Date.now();
      const nc = await getNats();
      const latencyMs = await nc.rtt();
      return {
        ok: !nc.isClosed(),
        latencyMs: latencyMs ?? Date.now() - start,
        server: nc.getServer(),
      };
    })(),
  ]);

  const settle = <T,>(result: PromiseSettledResult<T>) =>
    result.status === "fulfilled"
      ? { ok: true as const, ...result.value }
      : { ok: false as const, error: String(result.reason) };

  return {
    redis: settle(redisResult),
    database: settle(dbResult),
    nats: settle(natsResult),
    process: {
      uptimeSeconds: Math.round(process.uptime()),
      memory: process.memoryUsage(),
      loadAverage: (await import("os")).loadavg(),
      cpuCount: (await import("os")).cpus().length,
      totalMemoryMb: Math.round(((await import("os")).totalmem()) / 1024 / 1024),
      freeMemoryMb: Math.round(((await import("os")).freemem()) / 1024 / 1024),
      nodeVersion: process.version,
    },
    checkedAt: new Date(startedAt).toISOString(),
  };
};

const MAX_SCAN_KEYS = 200;

export const scanRedisKeys = async (pattern: string) => {
  const safePattern = pattern.trim() || "*";
  const keys: string[] = [];
  let cursor = "0";
  do {
    const result = await redis.scan(cursor, { MATCH: safePattern, COUNT: 100 });
    cursor = result.cursor;
    keys.push(...result.keys);
  } while (cursor !== "0" && keys.length < MAX_SCAN_KEYS);

  const preview = keys.slice(0, MAX_SCAN_KEYS);
  const details = await Promise.all(
    preview.map(async (key) => {
      const [type, ttl] = await Promise.all([redis.type(key), redis.ttl(key)]);
      return { key, type, ttl };
    }),
  );

  return { keys: details, truncated: keys.length >= MAX_SCAN_KEYS };
};

const MAX_VALUE_PREVIEW = 5_000;

export const getRedisKeyValue = async (key: string) => {
  const type = await redis.type(key);
  let value: unknown;

  switch (type) {
    case "string":
      value = await redis.get(key);
      break;
    case "hash":
      value = await redis.hGetAll(key);
      break;
    case "list":
      value = await redis.lRange(key, 0, 100);
      break;
    case "set":
      value = await redis.sMembers(key);
      break;
    case "zset":
      value = await redis.zRangeWithScores(key, 0, 100);
      break;
    case "none":
      return { type, ttl: -2, value: null };
    default:
      value = `<unsupported type: ${type}>`;
  }

  const serialized = JSON.stringify(value);
  const truncated = serialized.length > MAX_VALUE_PREVIEW;
  const ttl = await redis.ttl(key);

  return {
    type,
    ttl,
    value: truncated ? serialized.slice(0, MAX_VALUE_PREVIEW) : value,
    truncated,
  };
};
