import { and, asc, eq, gte, inArray, isNotNull, lte, ne, sql } from "drizzle-orm";
import { db } from "../../database/client.js";
import {
  board_tasks,
  contract_milestones,
  contracts,
  earning_history,
  meetings,
  service_bookings,
} from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import {
  bookingScope,
  contractScope,
  type DashboardScope,
} from "../dashboard/dashboard.service.js";
import { isIsoDate, ownTasks } from "./board.service.js";

export type CalendarKind = "MILESTONE" | "BOOKING" | "PAYMENT" | "MEETING" | "TASK";

export interface CalendarEvent {
  id: string;
  kind: CalendarKind;
  title: string;
  detail: string;
  /** South African calendar day. */
  date: string;
  /** Set for events with a time of day. */
  at: string | null;
  done: boolean;
  late: boolean;
  contractId: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SA_OFFSET_MS = 2 * 60 * 60 * 1000;
const MAX_DAYS = 100;
const LIMIT = 300;

const saDay = (date: Date) => new Date(date.getTime() + SA_OFFSET_MS).toISOString().slice(0, 10);

export const getCalendar = async (
  scope: DashboardScope,
  from: unknown,
  to: unknown,
): Promise<CalendarEvent[]> => {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new ApiError(400, "A date range is required.");
  const start = new Date(Date.parse(`${from}T00:00:00Z`) - SA_OFFSET_MS);
  const end = new Date(Date.parse(`${to}T00:00:00Z`) - SA_OFFSET_MS + DAY_MS);
  const days = (end.getTime() - start.getTime()) / DAY_MS;
  if (days < 1 || days > MAX_DAYS) throw new ApiError(400, "That date range is not supported.");

  const where = contractScope(scope);
  const today = saDay(new Date());

  const [milestones, bookings, payments, calls, tasks] = await Promise.all([
    db
      .select({
        id: contract_milestones.id,
        title: contract_milestones.title,
        contractTitle: contracts.title,
        contractId: contracts.id,
        date: contract_milestones.due_date,
        status: contract_milestones.status,
        submittedAt: contract_milestones.payment_requested_at,
      })
      .from(contract_milestones)
      .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
      .where(
        and(
          where,
          ne(contracts.status, "CANCELLED"),
          ne(contract_milestones.status, "CANCELLED"),
          gte(contract_milestones.due_date, from),
          lte(contract_milestones.due_date, to),
        ),
      )
      .orderBy(asc(contract_milestones.due_date))
      .limit(LIMIT),
    db
      .select({
        id: service_bookings.id,
        title: service_bookings.title,
        date: service_bookings.preferred_start,
        status: service_bookings.status,
      })
      .from(service_bookings)
      .where(
        and(
          bookingScope(scope),
          inArray(service_bookings.status, ["REQUESTED", "ACCEPTED", "PAID"]),
          isNotNull(service_bookings.preferred_start),
          gte(service_bookings.preferred_start, from),
          lte(service_bookings.preferred_start, to),
        ),
      )
      .limit(LIMIT),
    db
      .select({
        id: earning_history.id,
        title: contract_milestones.title,
        contractTitle: contracts.title,
        contractId: contracts.id,
        at: earning_history.created_at,
      })
      .from(earning_history)
      .innerJoin(contracts, eq(contracts.id, earning_history.contract_id))
      .innerJoin(contract_milestones, eq(contract_milestones.id, earning_history.milestone_id))
      .where(
        and(
          where,
          gte(earning_history.created_at, start),
          sql`${earning_history.created_at} < ${end.toISOString()}`,
        ),
      )
      .limit(LIMIT),
    db
      .select({
        id: meetings.id,
        contractTitle: contracts.title,
        contractId: contracts.id,
        at: meetings.started_at,
        status: meetings.status,
      })
      .from(meetings)
      .innerJoin(contracts, eq(contracts.conversation_id, meetings.conversation_id))
      .where(
        and(
          where,
          gte(meetings.started_at, start),
          sql`${meetings.started_at} < ${end.toISOString()}`,
        ),
      )
      .limit(LIMIT),
    db
      .select({
        id: board_tasks.id,
        title: board_tasks.title,
        tag: board_tasks.tag,
        date: board_tasks.due_date,
        status: board_tasks.status,
        contractId: board_tasks.contract_id,
      })
      .from(board_tasks)
      .where(
        and(ownTasks(scope), gte(board_tasks.due_date, from), lte(board_tasks.due_date, to)),
      )
      .limit(LIMIT),
  ]);

  const bookingDetail: Record<string, string> = {
    REQUESTED: "Requested start",
    ACCEPTED: "Accepted, awaiting payment",
    PAID: "Booked start",
  };

  const events: CalendarEvent[] = [
    ...milestones.map((row) => ({
      id: `milestone-${row.id}`,
      kind: "MILESTONE" as const,
      title: row.title,
      detail: row.contractTitle,
      date: row.date,
      at: null,
      done: row.status === "COMPLETED",
      late: row.status === "ACTIVE" && !row.submittedAt && row.date < today,
      contractId: row.contractId,
    })),
    ...bookings.map((row) => ({
      id: `booking-${row.id}`,
      kind: "BOOKING" as const,
      title: row.title,
      detail: bookingDetail[row.status] ?? "Booking",
      date: row.date!,
      at: null,
      done: false,
      late: false,
      contractId: null,
    })),
    ...payments.map((row) => ({
      id: `payment-${row.id}`,
      kind: "PAYMENT" as const,
      title: `${row.title} approved`,
      detail: row.contractTitle,
      date: saDay(row.at),
      at: row.at.toISOString(),
      done: true,
      late: false,
      contractId: row.contractId,
    })),
    // A conversation can carry more than one contract; show each call once.
    ...[...new Map(calls.map((row) => [row.id, row])).values()].map((row) => ({
      id: `meeting-${row.id}`,
      kind: "MEETING" as const,
      title: "Video call",
      detail: row.contractTitle,
      date: saDay(row.at),
      at: row.at.toISOString(),
      done: row.status === "ENDED",
      late: false,
      contractId: row.contractId,
    })),
    ...tasks.map((row) => ({
      id: `task-${row.id}`,
      kind: "TASK" as const,
      title: row.title,
      detail: row.tag ?? "Task",
      date: row.date!,
      at: null,
      done: row.status === "DONE",
      late: row.status !== "DONE" && row.date! < today,
      contractId: row.contractId,
    })),
  ];

  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.at ?? "").localeCompare(b.at ?? ""),
  );
};
