/** Shapes returned by the /workspace API. Kept identical in all four dashboard apps. */
import type { DashboardRole } from "@/lib/dashboard-data";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";
export type TaskPriority = "HIGH" | "MEDIUM" | "LOW";

export interface BoardTask {
  id: string;
  title: string;
  notes: string | null;
  tag: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assigneeId: string | null;
  contractId: string | null;
}

export interface BoardMilestone {
  id: string;
  contractId: string;
  title: string;
  contractTitle: string;
  amount: number;
  dueDate: string;
  status: TaskStatus;
}

export interface BoardData {
  tasks: BoardTask[];
  milestones: BoardMilestone[];
  projects: { id: string; title: string }[];
  people: { id: string; name: string; role: string; avatarUrl: string | null }[];
}

export type CalendarKind = "MILESTONE" | "BOOKING" | "PAYMENT" | "MEETING" | "TASK";

export interface CalendarEvent {
  id: string;
  kind: CalendarKind;
  title: string;
  detail: string;
  date: string;
  at: string | null;
  done: boolean;
  late: boolean;
  contractId: string | null;
}

export interface Kpi {
  value: number | null;
  previous: number | null;
  spark?: number[];
}

export interface AnalyticsData {
  days: number;
  trend: {
    bucketDays: number;
    points: { from: string; current: number; previous: number }[];
  };
  kpis: Record<
    | "money"
    | "milestones"
    | "newProjects"
    | "averageProject"
    | "onTime"
    | "approvalDays"
    | "bookingRate",
    Kpi
  >;
  categories: { name: string; total: number }[];
  heat: { date: string; count: number }[];
  top: {
    id: string;
    name: string;
    avatarUrl: string | null;
    group: string;
    released: number;
    projects: number;
  }[];
}

export type PersonGroup = "Team" | "Clients" | "Pros" | "Companies";

export interface Person {
  id: string;
  group: PersonGroup;
  name: string;
  role: string;
  avatarUrl: string | null;
  verified: boolean;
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

/** Admin has no single-contract page, so it opens the list. */
export const contractHref = (role: DashboardRole, id: string) =>
  role === "admin" ? "/contracts" : `/contracts?contractId=${id}`;

/** Today's date in South Africa, as YYYY-MM-DD. */
export const todayKey = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date());

const DAY_MS = 24 * 60 * 60 * 1000;
export const addDays = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
/** Formats a YYYY-MM-DD key without shifting it into another time zone. */
export const formatKey = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-ZA", { ...options, timeZone: "UTC" }).format(
    new Date(`${key}T00:00:00Z`),
  );
