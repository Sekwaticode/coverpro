import { and, eq, gte, or, sql } from "drizzle-orm";
import { db } from "../../database/client.js";
import {
  contract_milestones,
  contracts,
  earning_history,
  service_bookings,
  service_listings,
} from "../../database/schema.js";
import {
  bookingScope,
  contractScope,
  type DashboardScope,
} from "../dashboard/dashboard.service.js";
import { getPeople } from "./people.service.js";

export const ANALYTICS_RANGES = [30, 90, 365] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;
const SA_OFFSET_MS = 2 * 60 * 60 * 1000;
const HEAT_WEEKS = 20;
/** Days per point on the trend line, so each range has a readable number of points. */
const BUCKET_DAYS: Record<AnalyticsRange, number> = { 30: 1, 90: 7, 365: 30 };
const TOP = 5;

const saDay = (date: Date) => new Date(date.getTime() + SA_OFFSET_MS).toISOString().slice(0, 10);
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayKey = (value: number) => new Date(value * DAY_MS).toISOString().slice(0, 10);
const average = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const round = (value: number | null, digits = 0) =>
  value === null ? null : Number(value.toFixed(digits));

export const getAnalytics = async (scope: DashboardScope, days: AnalyticsRange) => {
  const where = contractScope(scope);
  const isPro = scope.role === "pro" || scope.role === "agency";
  const bucketDays = BUCKET_DAYS[days];
  // Whole buckets only, so every point on the line covers the same number of days.
  const buckets = Math.ceil(days / bucketDays);
  const span = buckets * bucketDays;

  const today = dayNumber(saDay(new Date()));
  const currentFrom = today - span + 1;
  const previousFrom = currentFrom - span;
  const heatFrom = today - (HEAT_WEEKS * 7 - 1);
  const since = new Date(Math.min(previousFrom, heatFrom) * DAY_MS - SA_OFFSET_MS);

  const [released, milestones, started, bookings, people] = await Promise.all([
    db
      .select({
        gross: earning_history.amount,
        fee: sql<string>`${earning_history.platform_fee_amount} + ${earning_history.escrow_fee_amount}`,
        at: earning_history.created_at,
        category: service_listings.category,
        fromBooking: sql<boolean>`${contracts.booking_id} is not null`,
      })
      .from(earning_history)
      .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
      .leftJoin(service_bookings, eq(service_bookings.id, contracts.booking_id))
      .leftJoin(service_listings, eq(service_listings.id, service_bookings.listing_id))
      .where(and(where, gte(earning_history.created_at, since))),
    db
      .select({
        dueDate: contract_milestones.due_date,
        submittedAt: contract_milestones.payment_requested_at,
        completedAt: contract_milestones.completed_at,
      })
      .from(contract_milestones)
      .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
      .where(
        and(
          where,
          or(
            gte(contract_milestones.completed_at, since),
            gte(contract_milestones.payment_requested_at, since),
          ),
        ),
      ),
    db
      .select({ total: contracts.total_amount, at: contracts.created_at })
      .from(contracts)
      .where(and(where, gte(contracts.created_at, since))),
    db
      .select({ status: service_bookings.status, at: service_bookings.created_at })
      .from(service_bookings)
      .where(and(bookingScope(scope), gte(service_bookings.created_at, since))),
    getPeople(scope),
  ]);

  const value = (row: { gross: string; fee: string }) =>
    isPro ? Number(row.gross) - Number(row.fee) : Number(row.gross);
  const dayOf = (date: Date) => dayNumber(saDay(date));
  const inCurrent = (date: Date | null) => !!date && dayOf(date) >= currentFrom;
  const inPrevious = (date: Date | null) =>
    !!date && dayOf(date) >= previousFrom && dayOf(date) < currentFrom;

  const series = (from: number) => {
    const points = Array.from({ length: buckets }, () => 0);
    for (const row of released) {
      const index = Math.floor((dayOf(row.at) - from) / bucketDays);
      if (index >= 0 && index < buckets) points[index]! += value(row);
    }
    return points.map((point) => Number(point.toFixed(2)));
  };
  const current = series(currentFrom);
  const previous = series(previousFrom);

  /** The same figure for both periods, plus a short trend for the sparkline. */
  const kpi = (read: (inside: (date: Date | null) => boolean) => number | null) => ({
    value: read(inCurrent),
    previous: read(inPrevious),
  });
  const countSeries = (dates: (Date | null)[]) => {
    const points = Array.from({ length: buckets }, () => 0);
    for (const date of dates) {
      if (!date) continue;
      const index = Math.floor((dayOf(date) - currentFrom) / bucketDays);
      if (index >= 0 && index < buckets) points[index]! += 1;
    }
    return points;
  };

  const completed = milestones.filter((row) => row.completedAt);

  // Where the money came from, largest first.
  const categoryTotals = new Map<string, number>();
  for (const row of released) {
    if (!inCurrent(row.at)) continue;
    const name = row.category ?? (row.fromBooking ? "Removed services" : "Earlier contracts");
    categoryTotals.set(name, (categoryTotals.get(name) ?? 0) + value(row));
  }
  const ranked = [...categoryTotals]
    .map(([name, total]) => ({ name, total: Number(total.toFixed(2)) }))
    .sort((a, b) => b.total - a.total);
  const categories = ranked.slice(0, TOP - 1);
  const rest = ranked.slice(TOP - 1).reduce((sum, item) => sum + item.total, 0);
  if (rest > 0) categories.push({ name: "Other", total: Number(rest.toFixed(2)) });

  // One count per thing that happened: work submitted, work approved, project started.
  const activity = new Map<number, number>();
  const mark = (date: Date | null) => {
    if (!date) return;
    const day = dayOf(date);
    if (day >= heatFrom) activity.set(day, (activity.get(day) ?? 0) + 1);
  };
  milestones.forEach((row) => {
    mark(row.submittedAt);
    mark(row.completedAt);
  });
  started.forEach((row) => mark(row.at));

  return {
    days,
    trend: {
      bucketDays,
      points: current.map((amount, index) => ({
        from: dayKey(currentFrom + index * bucketDays),
        current: amount,
        previous: previous[index] ?? 0,
      })),
    },
    kpis: {
      money: {
        ...kpi((inside) =>
          round(
            released.filter((row) => inside(row.at)).reduce((sum, row) => sum + value(row), 0),
            2,
          ),
        ),
        spark: current,
      },
      milestones: {
        ...kpi((inside) => completed.filter((row) => inside(row.completedAt)).length),
        spark: countSeries(completed.map((row) => row.completedAt)),
      },
      newProjects: {
        ...kpi((inside) => started.filter((row) => inside(row.at)).length),
        spark: countSeries(started.map((row) => row.at)),
      },
      averageProject: kpi((inside) =>
        round(
          average(started.filter((row) => inside(row.at)).map((row) => Number(row.total))),
          2,
        ),
      ),
      /** Delivered (submitted) on or before the due date, in percent. */
      onTime: kpi((inside) => {
        const delivered = completed.filter((row) => inside(row.completedAt));
        if (!delivered.length) return null;
        const onTime = delivered.filter(
          (row) => saDay(row.submittedAt ?? row.completedAt!) <= row.dueDate,
        ).length;
        return Math.round((onTime / delivered.length) * 100);
      }),
      /** Days from submitting work to the client approving it. */
      approvalDays: kpi((inside) =>
        round(
          average(
            completed
              .filter((row) => inside(row.completedAt) && row.submittedAt)
              .map((row) =>
                Math.max(0, (row.completedAt!.getTime() - row.submittedAt!.getTime()) / DAY_MS),
              ),
          ),
          1,
        ),
      ),
      /** Share of booking requests that were paid for, in percent. */
      bookingRate: kpi((inside) => {
        const asked = bookings.filter((row) => inside(row.at));
        if (!asked.length) return null;
        return Math.round(
          (asked.filter((row) => row.status === "PAID").length / asked.length) * 100,
        );
      }),
    },
    categories,
    heat: Array.from({ length: HEAT_WEEKS * 7 }, (_, index) => ({
      date: dayKey(heatFrom + index),
      count: activity.get(heatFrom + index) ?? 0,
    })),
    // All-time ranking; team members have no money of their own.
    top: people
      .filter((person) => person.group !== "Team")
      .sort((a, b) => b.released - a.released)
      .slice(0, TOP)
      .map(({ id, name, avatarUrl, group, released: total, active, completed: done }) => ({
        id,
        name,
        avatarUrl,
        group,
        released: total,
        projects: active + done,
      })),
  };
};
