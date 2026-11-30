/**
 * Everyone this account works with, with their workload and money:
 * clients see the pros and companies they hired, pros see their clients, agencies see
 * their team and clients, admins see the busiest of each.
 */
import { desc, eq, sql } from "drizzle-orm";
import { PLATFORM_FEE_RATE } from "../../config/constants.js";
import { PRIVATE_CLIENT_NAME } from "../../database/client-display-name.js";
import { db } from "../../database/client.js";
import {
  board_tasks,
  client_metadata,
  contract_milestones,
  contracts,
} from "../../database/schema.js";
import { contractScope, type DashboardScope } from "../dashboard/dashboard.service.js";
import { getListingOwners } from "../listings/listings.service.js";
import { getAgencyPeople } from "./board.service.js";

export type PersonGroup = "Team" | "Clients" | "Pros" | "Companies";

export interface Person {
  id: string;
  group: PersonGroup;
  name: string;
  role: string;
  avatarUrl: string | null;
  verified: boolean;
  /** ID used by the public profile pages; null when there is no profile to open. */
  profileId: string | null;
  active: number;
  completed: number;
  released: number;
  held: number;
  openMilestones: number;
  openTasks: number;
  doneTasks: number;
  projects: { id: string; title: string; status: string }[];
  tasks: { id: string; title: string; status: string; dueDate: string | null }[];
}

const MAX_CONTRACTS = 1000;
const MAX_PER_GROUP = 60;
const SHOWN_PROJECTS = 5;

const loadContracts = async (scope: DashboardScope) => {
  const rows = await db
    .select({
      id: contracts.id,
      title: contracts.title,
      status: contracts.status,
      client_id: contracts.client_id,
      freelancer_id: contracts.freelancer_id,
      agency_id: contracts.agency_id,
      company: client_metadata.company_name,
      clientProfile: client_metadata.industry,
      released: sql<string>`coalesce(sum(${contract_milestones.amount}) filter (where ${contract_milestones.status} = 'COMPLETED'), 0)`,
      held: sql<string>`coalesce(sum(${contract_milestones.amount}) filter (where
        ${contracts.status} in ('PENDING', 'ACTIVE')
        and ${contract_milestones.status} not in ('COMPLETED', 'CANCELLED')
        and ((${contracts.tradesafe_transaction_id} is not null and ${contract_milestones.tradesafe_allocation_id} is not null)
          or ${contract_milestones.funded_at} is not null)), 0)`,
      openMilestones: sql<string>`count(*) filter (where ${contracts.status} = 'ACTIVE' and ${contract_milestones.status} in ('PENDING', 'ACTIVE'))`,
    })
    .from(contracts)
    .innerJoin(contract_milestones, eq(contract_milestones.contract_id, contracts.id))
    .leftJoin(client_metadata, eq(client_metadata.auth_id, contracts.client_id))
    .where(contractScope(scope))
    .groupBy(contracts.id, client_metadata.company_name, client_metadata.industry)
    .orderBy(desc(contracts.created_at))
    .limit(MAX_CONTRACTS);
  return rows.map((row) => ({
    ...row,
    released: Number(row.released),
    held: Number(row.held),
    openMilestones: Number(row.openMilestones),
  }));
};

type ContractRow = Awaited<ReturnType<typeof loadContracts>>[number];

const summarise = (rows: ContractRow[], net: boolean) => {
  const keep = net ? 1 - PLATFORM_FEE_RATE : 1;
  const money = (total: number) => Number((total * keep).toFixed(2));
  return {
    active: rows.filter((row) => row.status === "ACTIVE" || row.status === "PENDING").length,
    completed: rows.filter((row) => row.status === "COMPLETED").length,
    released: money(rows.reduce((sum, row) => sum + row.released, 0)),
    held: money(rows.reduce((sum, row) => sum + row.held, 0)),
    openMilestones: rows.reduce((sum, row) => sum + row.openMilestones, 0),
    projects: rows
      .slice(0, SHOWN_PROJECTS)
      .map((row) => ({ id: row.id, title: row.title, status: row.status })),
    openTasks: 0,
    doneTasks: 0,
    tasks: [],
  };
};

const groupBy = (rows: ContractRow[], key: (row: ContractRow) => string | null) => {
  const groups = new Map<string, ContractRow[]>();
  for (const row of rows) {
    const id = key(row);
    if (id) groups.set(id, [...(groups.get(id) ?? []), row]);
  }
  return groups;
};

const busiest = <T extends { active: number; released: number }>(people: T[]) =>
  people
    .sort((a, b) => b.active - a.active || b.released - a.released)
    .slice(0, MAX_PER_GROUP);

const clientsOf = async (rows: ContractRow[], net: boolean): Promise<Person[]> => {
  const groups = [...groupBy(rows, (row) => row.client_id)].map(([id, list]) => ({
    id,
    list,
    ...summarise(list, net),
  }));
  return busiest(groups).map(({ id, list, ...summary }) => ({
    id,
    group: "Clients",
    name: list[0]!.company ?? PRIVATE_CLIENT_NAME,
    role: list[0]!.clientProfile ?? "Client",
    avatarUrl: null,
    verified: false,
    profileId: null,
    ...summary,
  }));
};

const prosOf = async (rows: ContractRow[]): Promise<Person[]> => {
  const groups = busiest(
    [...groupBy(rows, (row) => row.freelancer_id ?? row.agency_id)].map(([id, list]) => ({
      id,
      first: list[0]!,
      ...summarise(list, false),
    })),
  );
  const owners = groups.length ? await getListingOwners(groups.map((item) => item.first)) : null;
  return groups.map(({ first, ...summary }) => {
    const owner = owners?.get(first.id);
    const isAgency = Boolean(first.agency_id);
    return {
      group: isAgency ? "Companies" : "Pros",
      name: owner?.name ?? (isAgency ? "Company" : "Pro"),
      role: isAgency ? "Company" : "Pro",
      avatarUrl: owner?.avatarUrl ?? null,
      verified: owner?.verified ?? false,
      profileId: owner?.profileId ?? null,
      ...summary,
    };
  });
};

const teamOf = async (agencyId: string): Promise<Person[]> => {
  const [members, tasks] = await Promise.all([
    getAgencyPeople(agencyId),
    db
      .select({
        id: board_tasks.id,
        title: board_tasks.title,
        status: board_tasks.status,
        dueDate: board_tasks.due_date,
        assigneeId: board_tasks.assignee_id,
      })
      .from(board_tasks)
      .where(eq(board_tasks.agency_id, agencyId)),
  ]);
  return members.map((member) => {
    const assigned = tasks.filter((task) => task.assigneeId === member.id);
    const open = assigned.filter((task) => task.status !== "DONE");
    return {
      id: member.id,
      group: "Team",
      name: member.name,
      role: member.role,
      avatarUrl: member.avatarUrl,
      verified: false,
      profileId: null,
      active: 0,
      completed: 0,
      released: 0,
      held: 0,
      openMilestones: 0,
      openTasks: open.length,
      doneTasks: assigned.length - open.length,
      projects: [],
      tasks: open.map(({ id, title, status, dueDate }) => ({ id, title, status, dueDate })),
    };
  });
};

export const getPeople = async (scope: DashboardScope): Promise<Person[]> => {
  const rows = await loadContracts(scope);
  switch (scope.role) {
    case "client":
      return prosOf(rows);
    case "pro":
      return clientsOf(rows, true);
    case "agency":
      return [...(await teamOf(scope.agencyId)), ...(await clientsOf(rows, true))];
    case "admin":
      return [...(await prosOf(rows)), ...(await clientsOf(rows, false))];
  }
};
