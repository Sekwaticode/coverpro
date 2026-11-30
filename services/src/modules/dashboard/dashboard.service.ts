/**
 * Money and project figures for the client, pro, agency and admin dashboards.
 * Every role gets the same shape; only the set of contracts it covers differs.
 */
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { PLATFORM_FEE_RATE } from "../../config/constants.js";
import { clientDisplayName } from "../../database/client-display-name.js";
import { db } from "../../database/client.js";
import {
  accounts,
  agency_metadata,
  client_metadata,
  connects_purchase_history,
  contract_milestones,
  contracts,
  earning_history,
  job_posts,
  proposals,
  service_bookings,
  service_listings,
  tradesafe_transactions,
} from "../../database/schema.js";
import { getListingOwners } from "../listings/listings.service.js";

export type DashboardScope =
  | { role: "client"; clientId: string }
  | { role: "pro"; freelancerId: string }
  | { role: "agency"; agencyId: string }
  | { role: "admin" };

type MilestoneState = "AWAITING_APPROVAL" | "IN_PROGRESS" | "QUEUED";
type PaymentKind = "FUNDED" | "RELEASED" | "REFUNDED";
type ProjectStatus = "PENDING" | "ACTIVE" | "COMPLETED" | "CANCELLED";

export interface DashboardData {
  /** CoverPro's cut of each milestone, e.g. 0.1. */
  feeRate: number;
  money: {
    /** Everything held in escrow right now, before fees. */
    escrowHeld: number;
    /** CoverPro's share of what is held. */
    escrowFees: number;
    escrowAwaitingApproval: number;
    escrowInProgress: number;
    escrowQueued: number;
    /** Approved and released to pros to date, before fees. */
    released: number;
    releasedFees: number;
    /** Cancelled before release: returned, or being returned, to the client. */
    refunded: number;
  };
  projects: {
    total: number;
    /** Not started: open booking requests plus contract offers not yet accepted. */
    pending: number;
    active: number;
    completed: number;
    cancelled: number;
  };
  bookings: { requested: number; awaitingPayment: number; openValue: number };
  milestones: {
    total: number;
    completed: number;
    awaitingApproval: number;
    inProgress: number;
    queued: number;
    overdue: number;
  };
  /** Released per month, oldest first; the last entry is the current month. */
  months: { month: string; gross: number; fees: number }[];
  upcoming: {
    id: string;
    contractId: string;
    title: string;
    contractTitle: string;
    amount: number;
    dueDate: string;
    state: MilestoneState;
    overdue: boolean;
  }[];
  recentProjects: {
    id: string;
    title: string;
    counterparty: string;
    status: ProjectStatus;
    total: number;
    released: number;
    held: number;
    progress: number;
  }[];
  payments: {
    id: string;
    kind: PaymentKind;
    contractId: string;
    title: string;
    amount: number;
    fee: number;
    date: Date;
  }[];
}

const MONTHS_SHOWN = 6;
const LIST_LIMIT = 6;
const SA_OFFSET_MS = 2 * 60 * 60 * 1000;

const feeRate = sql.raw(String(PLATFORM_FEE_RATE));
const amount = contract_milestones.amount;
const fee = sql`round(${amount} * ${feeRate}, 2)`;

/**
 * The milestone's money is sitting in escrow. TradeSafe contracts are paid in full
 * upfront (one allocation per milestone); older ones were funded milestone by milestone.
 */
const isHeld = sql`(
  ${contracts.status} in ('PENDING', 'ACTIVE')
  and ${contract_milestones.status} not in ('COMPLETED', 'CANCELLED')
  and (
    (${contracts.tradesafe_transaction_id} is not null and ${contract_milestones.tradesafe_allocation_id} is not null)
    or ${contract_milestones.funded_at} is not null
  )
)`;

const isRefunded = sql`(
  ${contracts.status} = 'CANCELLED'
  and ${contract_milestones.status} = 'CANCELLED'
  and ${contracts.tradesafe_transaction_id} is not null
  and ${contract_milestones.tradesafe_allocation_id} is not null
)`;

const isAwaitingApproval = sql`(${contract_milestones.status} = 'ACTIVE' and ${contract_milestones.payment_requested_at} is not null)`;
const isInProgress = sql`(${contract_milestones.status} = 'ACTIVE' and ${contract_milestones.payment_requested_at} is null)`;
const isQueued = sql`(${contract_milestones.status} = 'PENDING')`;
const saToday = sql`(now() at time zone 'Africa/Johannesburg')::date`;
const isOverdue = sql`(${contracts.status} = 'ACTIVE' and ${isInProgress} and ${contract_milestones.due_date} < ${saToday})`;

const sumWhere = (value: SQL | typeof amount, condition: SQL) =>
  sql<string>`coalesce(sum(${value}) filter (where ${condition}), 0)`;
const countWhere = (condition: SQL) => sql<string>`count(*) filter (where ${condition})`;

export const contractScope = (scope: DashboardScope): SQL | undefined => {
  switch (scope.role) {
    case "client":
      return eq(contracts.client_id, scope.clientId);
    case "pro":
      return eq(contracts.freelancer_id, scope.freelancerId);
    case "agency":
      return eq(contracts.agency_id, scope.agencyId);
    case "admin":
      return undefined;
  }
};

export const bookingScope = (scope: DashboardScope): SQL | undefined => {
  switch (scope.role) {
    case "client":
      return eq(service_bookings.client_id, scope.clientId);
    case "pro":
      return eq(service_bookings.freelancer_id, scope.freelancerId);
    case "agency":
      return eq(service_bookings.agency_id, scope.agencyId);
    case "admin":
      return undefined;
  }
};

/** The last `MONTHS_SHOWN` month keys (YYYY-MM) in South African time, oldest first. */
const recentMonthKeys = () => {
  const now = new Date(Date.now() + SA_OFFSET_MS);
  return Array.from({ length: MONTHS_SHOWN }, (_, index) =>
    new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS_SHOWN - 1 - index), 1),
    )
      .toISOString()
      .slice(0, 7),
  );
};

const getMilestoneTotals = async (where: SQL | undefined) => {
  const [row] = await db
    .select({
      held: sumWhere(amount, isHeld),
      heldFees: sumWhere(fee, isHeld),
      heldAwaiting: sumWhere(amount, sql`${isHeld} and ${isAwaitingApproval}`),
      heldInProgress: sumWhere(amount, sql`${isHeld} and ${isInProgress}`),
      heldQueued: sumWhere(amount, sql`${isHeld} and ${isQueued}`),
      refunded: sumWhere(amount, isRefunded),
      total: countWhere(sql`${contract_milestones.status} <> 'CANCELLED'`),
      completed: countWhere(sql`${contract_milestones.status} = 'COMPLETED'`),
      awaitingApproval: countWhere(sql`${contracts.status} = 'ACTIVE' and ${isAwaitingApproval}`),
      inProgress: countWhere(sql`${contracts.status} = 'ACTIVE' and ${isInProgress}`),
      queued: countWhere(sql`${contracts.status} in ('PENDING', 'ACTIVE') and ${isQueued}`),
      overdue: countWhere(isOverdue),
    })
    .from(contract_milestones)
    .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
    .where(where);
  return row;
};

/** Pros also pay TradeSafe's fee; for everyone else only CoverPro's fee is of interest. */
const releasedFee = (scope: DashboardScope) =>
  scope.role === "pro" || scope.role === "agency"
    ? sql<string>`${earning_history.platform_fee_amount} + ${earning_history.escrow_fee_amount}`
    : sql<string>`${earning_history.platform_fee_amount}`;

const getReleasedTotals = async (scope: DashboardScope, where: SQL | undefined) => {
  const [row] = await db
    .select({
      gross: sql<string>`coalesce(sum(${earning_history.amount}), 0)`,
      fees: sql<string>`coalesce(sum(${releasedFee(scope)}), 0)`,
    })
    .from(earning_history)
    .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
    .where(where);
  return row;
};

const getMonthlyReleased = async (scope: DashboardScope, where: SQL | undefined) => {
  const keys = recentMonthKeys();
  const spanStart = new Date(Date.parse(`${keys[0]}-01T00:00:00Z`) - SA_OFFSET_MS);
  const month = sql<string>`to_char(${earning_history.created_at} at time zone 'Africa/Johannesburg', 'YYYY-MM')`;
  const rows = await db
    .select({
      month,
      gross: sql<string>`sum(${earning_history.amount})`,
      fees: sql<string>`sum(${releasedFee(scope)})`,
    })
    .from(earning_history)
    .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
    .where(and(where, sql`${earning_history.created_at} >= ${spanStart.toISOString()}`))
    .groupBy(month);
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  return keys.map((key) => ({
    month: key,
    gross: Number(byMonth.get(key)?.gross ?? 0),
    fees: Number(byMonth.get(key)?.fees ?? 0),
  }));
};

const getContractCounts = async (where: SQL | undefined) => {
  const rows = await db
    .select({ status: contracts.status, value: count() })
    .from(contracts)
    .where(where)
    .groupBy(contracts.status);
  const of = (status: ProjectStatus) =>
    Number(rows.find((row) => row.status === status)?.value ?? 0);
  return {
    pending: of("PENDING"),
    active: of("ACTIVE"),
    completed: of("COMPLETED"),
    cancelled: of("CANCELLED"),
  };
};

const getBookingTotals = async (where: SQL | undefined) => {
  const [row] = await db
    .select({
      requested: countWhere(sql`${service_bookings.status} = 'REQUESTED'`),
      awaitingPayment: countWhere(sql`${service_bookings.status} = 'ACCEPTED'`),
      openValue: sql<string>`coalesce(sum(${service_bookings.price}) filter (where ${service_bookings.status} in ('REQUESTED', 'ACCEPTED')), 0)`,
    })
    .from(service_bookings)
    .where(where);
  return {
    requested: Number(row?.requested ?? 0),
    awaitingPayment: Number(row?.awaitingPayment ?? 0),
    openValue: Number(row?.openValue ?? 0),
  };
};

const getUpcomingMilestones = async (where: SQL | undefined) => {
  const rows = await db
    .select({
      id: contract_milestones.id,
      contractId: contracts.id,
      title: contract_milestones.title,
      contractTitle: contracts.title,
      amount,
      dueDate: contract_milestones.due_date,
      awaitingApproval: sql<boolean>`${isAwaitingApproval}`,
      inProgress: sql<boolean>`${isInProgress}`,
      overdue: sql<boolean>`${isOverdue}`,
    })
    .from(contract_milestones)
    .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
    .where(
      and(
        where,
        eq(contracts.status, "ACTIVE"),
        inArray(contract_milestones.status, ["ACTIVE", "PENDING"]),
      ),
    )
    .orderBy(
      desc(sql`${isAwaitingApproval}`),
      desc(sql`${isInProgress}`),
      asc(contract_milestones.due_date),
    )
    .limit(LIST_LIMIT);
  return rows.map((row) => {
    const state: MilestoneState = row.awaitingApproval
      ? "AWAITING_APPROVAL"
      : row.inProgress
        ? "IN_PROGRESS"
        : "QUEUED";
    return {
      id: row.id,
      contractId: row.contractId,
      title: row.title,
      contractTitle: row.contractTitle,
      amount: Number(row.amount),
      dueDate: row.dueDate,
      state,
      overdue: row.overdue,
    };
  });
};

const getRecentProjects = async (scope: DashboardScope, where: SQL | undefined) => {
  const rows = await db
    .select({
      id: contracts.id,
      title: contracts.title,
      status: contracts.status,
      total: contracts.total_amount,
      freelancer_id: contracts.freelancer_id,
      agency_id: contracts.agency_id,
      clientName: clientDisplayName,
      released: sumWhere(amount, sql`${contract_milestones.status} = 'COMPLETED'`),
      held: sumWhere(amount, isHeld),
      milestones: countWhere(sql`${contract_milestones.status} <> 'CANCELLED'`),
      done: countWhere(sql`${contract_milestones.status} = 'COMPLETED'`),
    })
    .from(contracts)
    .innerJoin(contract_milestones, eq(contract_milestones.contract_id, contracts.id))
    .leftJoin(client_metadata, eq(client_metadata.auth_id, contracts.client_id))
    .where(where)
    .groupBy(contracts.id, client_metadata.company_name)
    .orderBy(
      // Work still under way first, then the most recently touched.
      sql`case ${contracts.status} when 'ACTIVE' then 0 when 'PENDING' then 1 else 2 end`,
      desc(contracts.updated_at),
    )
    .limit(LIST_LIMIT);

  // Pros see the client; clients see who they hired; admin sees both.
  const needsPro = scope.role === "client" || scope.role === "admin";
  const owners = needsPro && rows.length ? await getListingOwners(rows) : null;

  return rows.map((row) => {
    const pro = owners?.get(row.id)?.name ?? "Pro";
    const milestones = Number(row.milestones);
    return {
      id: row.id,
      title: row.title,
      counterparty:
        scope.role === "client"
          ? pro
          : scope.role === "admin"
            ? `${row.clientName} → ${pro}`
            : row.clientName,
      status: row.status,
      total: Number(row.total),
      released: Number(row.released),
      held: Number(row.held),
      progress: milestones ? Math.round((Number(row.done) / milestones) * 100) : 0,
    };
  });
};

const getRecentPayments = async (scope: DashboardScope, where: SQL | undefined): Promise<DashboardData["payments"]> => {
  const [released, escrowed, legacyFunded, refunds] = await Promise.all([
    db
      .select({
        id: earning_history.id,
        contractId: contracts.id,
        title: contract_milestones.title,
        amount: earning_history.amount,
        fee: releasedFee(scope),
        date: earning_history.created_at,
      })
      .from(earning_history)
      .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
      .innerJoin(contract_milestones, eq(contract_milestones.id, earning_history.milestone_id))
      .where(where)
      .orderBy(desc(earning_history.created_at))
      .limit(LIST_LIMIT),
    // TradeSafe: the whole contract is paid into escrow when it is created.
    db
      .select({
        id: contracts.id,
        contractId: contracts.id,
        title: contracts.title,
        amount: sumWhere(amount, sql`${contract_milestones.tradesafe_allocation_id} is not null`),
        date: contracts.created_at,
      })
      .from(contracts)
      .innerJoin(contract_milestones, eq(contract_milestones.contract_id, contracts.id))
      .where(and(where, isNotNull(contracts.tradesafe_transaction_id)))
      .groupBy(contracts.id)
      .orderBy(desc(contracts.created_at))
      .limit(LIST_LIMIT),
    db
      .select({
        id: contract_milestones.id,
        contractId: contracts.id,
        title: contract_milestones.title,
        amount,
        date: contract_milestones.funded_at,
      })
      .from(contract_milestones)
      .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
      .where(
        and(
          where,
          isNull(contracts.tradesafe_transaction_id),
          isNotNull(contract_milestones.funded_at),
        ),
      )
      .orderBy(desc(contract_milestones.funded_at))
      .limit(LIST_LIMIT),
    db
      .select({
        id: contracts.id,
        contractId: contracts.id,
        title: contracts.title,
        amount: sumWhere(amount, isRefunded),
        date: contracts.cancelled_at,
      })
      .from(contracts)
      .innerJoin(contract_milestones, eq(contract_milestones.contract_id, contracts.id))
      .where(
        and(
          where,
          eq(contracts.status, "CANCELLED"),
          isNotNull(contracts.tradesafe_transaction_id),
          isNotNull(contracts.cancelled_at),
        ),
      )
      .groupBy(contracts.id)
      .orderBy(desc(contracts.cancelled_at))
      .limit(LIST_LIMIT),
  ]);

  const entry = (
    kind: PaymentKind,
    row: {
      id: string;
      contractId: string;
      title: string;
      amount: string;
      fee?: string;
      date: Date | null;
    },
  ) => ({
    id: `${kind}-${row.id}`,
    kind,
    contractId: row.contractId,
    title: row.title,
    amount: Number(row.amount),
    fee: Number(row.fee ?? 0),
    date: row.date!,
  });

  return [
    ...released.map((row) => entry("RELEASED", row)),
    ...escrowed.map((row) => entry("FUNDED", row)),
    ...legacyFunded.map((row) => entry("FUNDED", row)),
    ...refunds.map((row) => entry("REFUNDED", row)),
  ]
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, LIST_LIMIT);
};

export const getDashboard = async (scope: DashboardScope): Promise<DashboardData> => {
  const where = contractScope(scope);
  const [totals, released, months, contractCounts, bookings, upcoming, recentProjects, payments] =
    await Promise.all([
      getMilestoneTotals(where),
      getReleasedTotals(scope, where),
      getMonthlyReleased(scope, where),
      getContractCounts(where),
      getBookingTotals(bookingScope(scope)),
      getUpcomingMilestones(where),
      getRecentProjects(scope, where),
      getRecentPayments(scope, where),
    ]);

  const pending = contractCounts.pending + bookings.requested + bookings.awaitingPayment;

  return {
    feeRate: PLATFORM_FEE_RATE,
    money: {
      escrowHeld: Number(totals?.held ?? 0),
      escrowFees: Number(totals?.heldFees ?? 0),
      escrowAwaitingApproval: Number(totals?.heldAwaiting ?? 0),
      escrowInProgress: Number(totals?.heldInProgress ?? 0),
      escrowQueued: Number(totals?.heldQueued ?? 0),
      released: Number(released?.gross ?? 0),
      releasedFees: Number(released?.fees ?? 0),
      refunded: Number(totals?.refunded ?? 0),
    },
    projects: {
      ...contractCounts,
      pending,
      total: pending + contractCounts.active + contractCounts.completed + contractCounts.cancelled,
    },
    bookings,
    milestones: {
      total: Number(totals?.total ?? 0),
      completed: Number(totals?.completed ?? 0),
      awaitingApproval: Number(totals?.awaitingApproval ?? 0),
      inProgress: Number(totals?.inProgress ?? 0),
      queued: Number(totals?.queued ?? 0),
      overdue: Number(totals?.overdue ?? 0),
    },
    months,
    upcoming,
    recentProjects,
    payments,
  };
};

/** The shared figures for the whole platform, plus counts only admins see. */
export const getAdminDashboard = async () => {
  const [dashboard, [people], [agencies], [listings], [jobs], [sent], [connects], [disputes]] =
    await Promise.all([
      getDashboard({ role: "admin" }),
      db
        .select({
          pros: countWhere(sql`${accounts.role} = 'FREELANCER'`),
          clients: countWhere(sql`${accounts.role} = 'CLIENT'`),
        })
        .from(accounts),
      db.select({ value: count() }).from(agency_metadata),
      db
        .select({ value: count() })
        .from(service_listings)
        .where(eq(service_listings.status, "ACTIVE")),
      db.select({ value: count() }).from(job_posts),
      db.select({ value: count() }).from(proposals),
      db
        .select({ value: sql<string>`coalesce(sum(${connects_purchase_history.amount_paid}), 0)` })
        .from(connects_purchase_history)
        .where(eq(connects_purchase_history.status, "COMPLETED")),
      db
        .select({ value: count() })
        .from(tradesafe_transactions)
        .where(
          inArray(tradesafe_transactions.state, [
            "DISPUTED",
            "DISPUTED_EXTENDED",
            "DISPUTED_RENEGOTIATE",
          ]),
        ),
    ]);

  return {
    ...dashboard,
    platform: {
      pros: Number(people?.pros ?? 0),
      clients: Number(people?.clients ?? 0),
      agencies: Number(agencies?.value ?? 0),
      activeServices: Number(listings?.value ?? 0),
      jobPosts: Number(jobs?.value ?? 0),
      proposals: Number(sent?.value ?? 0),
      connectsRevenue: Number(connects?.value ?? 0),
      disputes: Number(disputes?.value ?? 0),
    },
  };
};
