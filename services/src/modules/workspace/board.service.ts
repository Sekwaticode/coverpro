/**
 * Kanban board. Two kinds of card:
 * - tasks: the owner's own to-dos, freely created and moved;
 * - milestones: contract work, read-only here because moving one means submitting
 *   work or releasing money, which only happens from the contract itself.
 */
import { createClerkClient } from "@clerk/backend";
import { and, asc, desc, eq, gte, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { env } from "../../config/env.js";
import { db } from "../../database/client.js";
import {
  agency_members,
  board_tasks,
  contract_milestones,
  contracts,
} from "../../database/schema.js";
import { ApiError } from "../../utils/api-error.js";
import { contractScope, type DashboardScope } from "../dashboard/dashboard.service.js";

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;
export const TASK_PRIORITIES = ["HIGH", "MEDIUM", "LOW"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

const MAX_TASKS = 300;
const MAX_MILESTONES = 80;
const DONE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

type TaskRow = typeof board_tasks.$inferSelect;

/** Whose board it is. Admins share one board: neither owner column is set. */
const boardOwner = (scope: DashboardScope) => {
  switch (scope.role) {
    case "client":
      return { account_id: scope.clientId, agency_id: null };
    case "pro":
      return { account_id: scope.freelancerId, agency_id: null };
    case "agency":
      return { account_id: null, agency_id: scope.agencyId };
    case "admin":
      return { account_id: null, agency_id: null };
  }
};

export const ownTasks = (scope: DashboardScope): SQL => {
  const owner = boardOwner(scope);
  return and(
    owner.account_id ? eq(board_tasks.account_id, owner.account_id) : isNull(board_tasks.account_id),
    owner.agency_id ? eq(board_tasks.agency_id, owner.agency_id) : isNull(board_tasks.agency_id),
  )!;
};

const toTask = (row: TaskRow) => ({
  id: row.id,
  title: row.title,
  notes: row.notes,
  tag: row.tag,
  status: row.status as TaskStatus,
  priority: row.priority as TaskPriority,
  dueDate: row.due_date,
  assigneeId: row.assignee_id,
  contractId: row.contract_id,
});

/** Names and photos for Clerk users; missing users are simply left out. */
const getUserCards = async (ids: string[]) => {
  const cards = new Map<string, { name: string; avatarUrl: string | null }>();
  const unique = [...new Set(ids)];
  if (!unique.length || !env.clerkSecretKey) return cards;
  try {
    const { data } = await createClerkClient({ secretKey: env.clerkSecretKey }).users.getUserList({
      userId: unique,
      limit: unique.length,
    });
    for (const user of data) {
      cards.set(user.id, { name: user.fullName || "Pro", avatarUrl: user.imageUrl || null });
    }
  } catch {
    // Callers fall back to a generic name.
  }
  return cards;
};

export const getAgencyPeople = async (agencyId: string) => {
  const members = (await db
    .select({ id: agency_members.freelancer_id, role: agency_members.role })
    .from(agency_members)
    .where(eq(agency_members.agency_id, agencyId))) as { id: string; role: string }[];
  const cards = await getUserCards(members.map((member) => member.id));
  return members.map((member) => ({
    id: member.id,
    role: member.role,
    name: cards.get(member.id)?.name ?? "Team member",
    avatarUrl: cards.get(member.id)?.avatarUrl ?? null,
  }));
};

export const getBoard = async (scope: DashboardScope) => {
  const where = contractScope(scope);
  const doneSince = new Date(Date.now() - DONE_WINDOW_MS);

  const [tasks, milestones, projects, people] = await Promise.all([
    db
      .select()
      .from(board_tasks)
      .where(ownTasks(scope))
      .orderBy(asc(board_tasks.position), asc(board_tasks.created_at))
      .limit(MAX_TASKS),
    db
      .select({
        id: contract_milestones.id,
        contractId: contracts.id,
        title: contract_milestones.title,
        contractTitle: contracts.title,
        amount: contract_milestones.amount,
        dueDate: contract_milestones.due_date,
        status: contract_milestones.status,
        submittedAt: contract_milestones.payment_requested_at,
      })
      .from(contract_milestones)
      .innerJoin(contracts, eq(contracts.id, contract_milestones.contract_id))
      .where(
        and(
          where,
          inArray(contracts.status, ["PENDING", "ACTIVE", "COMPLETED"]),
          or(
            inArray(contract_milestones.status, ["PENDING", "ACTIVE"]),
            and(
              eq(contract_milestones.status, "COMPLETED"),
              gte(contract_milestones.completed_at, doneSince),
            ),
          ),
        ),
      )
      // Newest completed work must not push open work off the board.
      .orderBy(
        sql`(${contract_milestones.status} = 'COMPLETED')`,
        asc(contract_milestones.due_date),
      )
      .limit(MAX_MILESTONES),
    db
      .select({ id: contracts.id, title: contracts.title })
      .from(contracts)
      .where(and(where, inArray(contracts.status, ["PENDING", "ACTIVE"])))
      .orderBy(desc(contracts.created_at))
      .limit(50),
    scope.role === "agency" ? getAgencyPeople(scope.agencyId) : Promise.resolve([]),
  ]);

  return {
    tasks: (tasks as TaskRow[]).map(toTask),
    milestones: milestones.map((row) => {
      const status: TaskStatus =
        row.status === "COMPLETED"
          ? "DONE"
          : row.status === "PENDING"
            ? "TODO"
            : row.submittedAt
              ? "REVIEW"
              : "IN_PROGRESS";
      return {
        id: row.id,
        contractId: row.contractId,
        title: row.title,
        contractTitle: row.contractTitle,
        amount: Number(row.amount),
        dueDate: row.dueDate,
        status,
      };
    }),
    projects,
    people,
  };
};

// ---------------------------------------------------------------------------
// Validation

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

export const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

const text = (value: unknown, name: string, max: number) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ApiError(400, `${name} is invalid.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new ApiError(400, `${name} is too long.`);
  return trimmed || null;
};

const oneOf = <T extends string>(value: unknown, options: readonly T[], name: string): T => {
  if (!options.includes(value as T)) throw new ApiError(400, `${name} is invalid.`);
  return value as T;
};

/** Only the fields present in the body, checked against what this owner may use. */
const parseFields = async (scope: DashboardScope, body: Record<string, unknown>) => {
  const fields: Partial<typeof board_tasks.$inferInsert> = {};
  if ("title" in body) {
    const title = text(body.title, "Title", 120);
    if (!title) throw new ApiError(400, "Give the task a title.");
    fields.title = title;
  }
  if ("notes" in body) fields.notes = text(body.notes, "Notes", 1000);
  if ("tag" in body) fields.tag = text(body.tag, "Label", 24);
  if ("priority" in body) fields.priority = oneOf(body.priority, TASK_PRIORITIES, "Priority");
  if ("dueDate" in body) {
    if (body.dueDate && !isIsoDate(body.dueDate)) throw new ApiError(400, "Due date is invalid.");
    fields.due_date = (body.dueDate as string) || null;
  }
  if ("assigneeId" in body) {
    fields.assignee_id = null;
    if (body.assigneeId) {
      const people = scope.role === "agency" ? await getAgencyPeopleIds(scope.agencyId) : [];
      if (!people.includes(body.assigneeId as string)) {
        throw new ApiError(400, "Choose someone on your team.");
      }
      fields.assignee_id = body.assigneeId as string;
    }
  }
  if ("contractId" in body) {
    fields.contract_id = null;
    if (body.contractId) {
      if (!isUuid(body.contractId)) throw new ApiError(400, "Project is invalid.");
      const [contract] = await db
        .select({ id: contracts.id })
        .from(contracts)
        .where(and(contractScope(scope), eq(contracts.id, body.contractId)))
        .limit(1);
      if (!contract) throw new ApiError(404, "Project not found.");
      fields.contract_id = contract.id;
    }
  }
  return fields;
};

const getAgencyPeopleIds = async (agencyId: string) =>
  (
    (await db
      .select({ id: agency_members.freelancer_id })
      .from(agency_members)
      .where(eq(agency_members.agency_id, agencyId))) as { id: string }[]
  ).map((member) => member.id);

const requireTaskId = (id: unknown) => {
  if (!isUuid(id)) throw new ApiError(404, "Task not found.");
  return id;
};

export const createTask = async (scope: DashboardScope, body: Record<string, unknown>) => {
  const fields = await parseFields(scope, { title: "", ...body });
  const status = "status" in body ? oneOf(body.status, TASK_STATUSES, "Status") : "TODO";
  const [usage] = await db
    .select({
      total: sql<string>`count(*)`,
      last: sql<string>`coalesce(max(${board_tasks.position}) filter (where ${board_tasks.status} = ${status}), 0)`,
    })
    .from(board_tasks)
    .where(ownTasks(scope));
  if (Number(usage?.total ?? 0) >= MAX_TASKS) {
    throw new ApiError(409, "This board is full. Delete some finished tasks first.");
  }

  const [row] = await db
    .insert(board_tasks)
    .values({
      ...boardOwner(scope),
      ...fields,
      title: fields.title!,
      status,
      position: Number(usage?.last ?? 0) + 1,
      completed_at: status === "DONE" ? new Date() : null,
    })
    .returning();
  return toTask(row as TaskRow);
};

/** Edits a task. With `status`, also moves it before `beforeId` (or to the end). */
export const updateTask = async (
  scope: DashboardScope,
  rawId: unknown,
  body: Record<string, unknown>,
) => {
  const id = requireTaskId(rawId);
  const fields = await parseFields(scope, body);
  const status = "status" in body ? oneOf(body.status, TASK_STATUSES, "Status") : null;
  const now = new Date();

  return db.transaction(async (transaction) => {
    const [current] = (await transaction
      .select()
      .from(board_tasks)
      .where(and(ownTasks(scope), eq(board_tasks.id, id)))
      .limit(1)
      .for("update")) as TaskRow[];
    if (!current) throw new ApiError(404, "Task not found.");

    if (status) {
      const column = (
        (await transaction
          .select({ id: board_tasks.id })
          .from(board_tasks)
          .where(and(ownTasks(scope), eq(board_tasks.status, status)))
          .orderBy(asc(board_tasks.position), asc(board_tasks.created_at))) as { id: string }[]
      )
        .map((row) => row.id)
        .filter((rowId) => rowId !== id);
      const at = column.indexOf(body.beforeId as string);
      column.splice(at < 0 ? column.length : at, 0, id);
      for (const [index, rowId] of column.entries()) {
        await transaction
          .update(board_tasks)
          .set({ position: index + 1 })
          .where(eq(board_tasks.id, rowId));
      }
    }

    const [row] = await transaction
      .update(board_tasks)
      .set({
        ...fields,
        ...(status
          ? { status, completed_at: status === "DONE" ? (current.completed_at ?? now) : null }
          : {}),
        updated_at: now,
      })
      .where(eq(board_tasks.id, id))
      .returning();
    return toTask(row as TaskRow);
  });
};

export const deleteTask = async (scope: DashboardScope, rawId: unknown) => {
  const id = requireTaskId(rawId);
  const [row] = await db
    .delete(board_tasks)
    .where(and(ownTasks(scope), eq(board_tasks.id, id)))
    .returning({ id: board_tasks.id });
  if (!row) throw new ApiError(404, "Task not found.");
};
