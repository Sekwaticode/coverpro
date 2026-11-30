/**
 * What CoverPro has made: its fee on approved milestones, plus past Connects sales.
 * TradeSafe's own fee is charged to the seller, so it does not come off these figures.
 * Running costs and tax are not recorded in this system.
 */
import { desc, eq, sql, sum } from "drizzle-orm";
import { PLATFORM_FEE_RATE } from "../../config/constants.js";
import { clientDisplayName } from "../../database/client-display-name.js";
import { db } from "../../database/client.js";
import {
  client_metadata,
  connects_purchase_history,
  contract_milestones,
  contracts,
  earning_history,
  service_bookings,
  service_listings,
} from "../../database/schema.js";
import { getListingOwners } from "../listings/listings.service.js";
import { getDashboard } from "./dashboard.service.js";

const MONTHS = 12;
const TOP = 6;
const SA_OFFSET_MS = 2 * 60 * 60 * 1000;

const feeSum = sql<string>`coalesce(sum(${earning_history.platform_fee_amount}), 0)`;
const monthOf = (column: typeof earning_history.created_at | typeof connects_purchase_history.created_at) =>
  sql<string>`to_char(${column} at time zone 'Africa/Johannesburg', 'YYYY-MM')`;
const cents = (value: number) => Math.round(value * 100) / 100;

export const getProfits = async () => {
  const earningMonth = monthOf(earning_history.created_at);
  const connectsMonth = monthOf(connects_purchase_history.created_at);

  const [feeRows, connectsRows, sourceRows, categoryRows, projectRows, recentRows, dashboard] =
    await Promise.all([
      db
        .select({
          month: earningMonth,
          fees: feeSum,
          gross: sql<string>`coalesce(sum(${earning_history.amount}), 0)`,
          milestones: sql<string>`count(*)`,
        })
        .from(earning_history)
        .groupBy(earningMonth),
      db
        .select({ month: connectsMonth, total: sum(connects_purchase_history.amount_paid) })
        .from(connects_purchase_history)
        .where(eq(connects_purchase_history.status, "COMPLETED"))
        .groupBy(connectsMonth),
      db
        .select({
          agency: sql<boolean>`${earning_history.agency_id} is not null`,
          fees: feeSum,
        })
        .from(earning_history)
        .groupBy(sql`${earning_history.agency_id} is not null`),
      db
        .select({
          category: service_listings.category,
          fromBooking: sql<boolean>`${contracts.booking_id} is not null`,
          fees: feeSum,
        })
        .from(earning_history)
        .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
        .leftJoin(service_bookings, eq(service_bookings.id, contracts.booking_id))
        .leftJoin(service_listings, eq(service_listings.id, service_bookings.listing_id))
        .groupBy(service_listings.category, sql`${contracts.booking_id} is not null`),
      db
        .select({
          id: contracts.id,
          title: contracts.title,
          freelancer_id: contracts.freelancer_id,
          agency_id: contracts.agency_id,
          client: clientDisplayName,
          gross: sql<string>`sum(${earning_history.amount})`,
          fees: feeSum,
        })
        .from(earning_history)
        .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
        .leftJoin(client_metadata, eq(client_metadata.auth_id, contracts.client_id))
        .groupBy(contracts.id, client_metadata.company_name)
        .orderBy(desc(sql`sum(${earning_history.platform_fee_amount})`))
        .limit(TOP),
      db
        .select({
          id: earning_history.id,
          milestone: contract_milestones.title,
          contract: contracts.title,
          gross: earning_history.amount,
          fee: earning_history.platform_fee_amount,
          date: earning_history.created_at,
        })
        .from(earning_history)
        .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
        .innerJoin(contract_milestones, eq(contract_milestones.id, earning_history.milestone_id))
        .orderBy(desc(earning_history.created_at))
        .limit(TOP),
      getDashboard({ role: "admin" }),
    ]);

  const fees = cents(feeRows.reduce((total, row) => total + Number(row.fees), 0));
  const gross = cents(feeRows.reduce((total, row) => total + Number(row.gross), 0));
  const milestones = feeRows.reduce((total, row) => total + Number(row.milestones), 0);
  const connects = cents(connectsRows.reduce((total, row) => total + Number(row.total ?? 0), 0));

  const now = new Date(Date.now() + SA_OFFSET_MS);
  const months = Array.from({ length: MONTHS }, (_, index) => {
    const month = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1 - index), 1),
    )
      .toISOString()
      .slice(0, 7);
    return {
      month,
      fees: Number(feeRows.find((row) => row.month === month)?.fees ?? 0),
      connects: Number(connectsRows.find((row) => row.month === month)?.total ?? 0),
    };
  });
  const year = String(now.getUTCFullYear());
  const inYear = <T extends { month: string }>(rows: T[], read: (row: T) => number) =>
    rows.filter((row) => row.month?.startsWith(year)).reduce((total, row) => total + read(row), 0);

  const categories = new Map<string, number>();
  for (const row of categoryRows) {
    const name = row.category ?? (row.fromBooking ? "Removed services" : "Job posts");
    categories.set(name, (categories.get(name) ?? 0) + Number(row.fees));
  }

  const owners = projectRows.length ? await getListingOwners(projectRows) : null;
  const { money } = dashboard;
  const total = (index: number) => {
    const month = months.at(index);
    return month ? cents(month.fees + month.connects) : 0;
  };

  return {
    feeRate: PLATFORM_FEE_RATE,
    total: cents(fees + connects),
    fees,
    connects,
    thisMonth: total(-1),
    lastMonth: total(-2),
    yearToDate: cents(
      inYear(feeRows, (row) => Number(row.fees)) +
        inYear(connectsRows, (row) => Number(row.total ?? 0)),
    ),
    /** Fee on money still in escrow: earned only when each milestone is approved. */
    expected: {
      total: money.escrowFees,
      awaitingApproval: cents(money.escrowAwaitingApproval * PLATFORM_FEE_RATE),
      inProgress: cents(money.escrowInProgress * PLATFORM_FEE_RATE),
      queued: cents(money.escrowQueued * PLATFORM_FEE_RATE),
    },
    processed: gross,
    paidToPros: cents(gross - fees),
    averageFee: milestones ? cents(fees / milestones) : 0,
    milestones,
    months,
    sources: {
      pros: Number(sourceRows.find((row) => !row.agency)?.fees ?? 0),
      companies: Number(sourceRows.find((row) => row.agency)?.fees ?? 0),
    },
    categories: [...categories]
      .map(([name, value]) => ({ name, total: cents(value) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, TOP),
    topProjects: projectRows.map((row) => ({
      id: row.id,
      title: row.title,
      parties: `${row.client} → ${owners?.get(row.id)?.name ?? "Pro"}`,
      gross: Number(row.gross),
      fees: Number(row.fees),
    })),
    recent: recentRows.map((row) => ({
      id: row.id,
      milestone: row.milestone,
      contract: row.contract,
      gross: Number(row.gross),
      fee: Number(row.fee),
      date: row.date,
    })),
  };
};
