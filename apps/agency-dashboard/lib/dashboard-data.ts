/**
 * Turns the API's dashboard figures into what each role sees. Kept identical in all
 * four dashboard apps. Clients see gross amounts (what they pay); pros and agencies
 * see amounts after CoverPro's fee (what they receive).
 */
import type {
  DashboardMilestone,
  DashboardPayment,
  DashboardStat,
  ProjectDashboardProps,
} from "@/components/ui/project-dashboard";

export type DashboardRole = "client" | "pro" | "agency" | "admin";

/** Shape returned by /dashboard/client, /dashboard/pro and /admin/dashboard. */
export interface DashboardData {
  feeRate: number;
  money: {
    escrowHeld: number;
    escrowFees: number;
    escrowAwaitingApproval: number;
    escrowInProgress: number;
    escrowQueued: number;
    released: number;
    releasedFees: number;
    refunded: number;
  };
  projects: {
    total: number;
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
  months: { month: string; gross: number; fees: number }[];
  upcoming: {
    id: string;
    contractId: string;
    title: string;
    contractTitle: string;
    amount: number;
    dueDate: string;
    state: "AWAITING_APPROVAL" | "IN_PROGRESS" | "QUEUED";
    overdue: boolean;
  }[];
  recentProjects: {
    id: string;
    title: string;
    counterparty: string;
    status: "PENDING" | "ACTIVE" | "COMPLETED" | "CANCELLED";
    total: number;
    released: number;
    held: number;
    progress: number;
  }[];
  payments: {
    id: string;
    kind: "FUNDED" | "RELEASED" | "REFUNDED";
    contractId: string;
    title: string;
    amount: number;
    fee: number;
    date: string;
  }[];
}

const rand = (value: number) =>
  `R${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const toCents = (value: number) => Math.round(value * 100) / 100;

const monthLabel = (key: string, month: "short" | "long") =>
  new Intl.DateTimeFormat("en-ZA", {
    month,
    ...(month === "long" ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  }).format(new Date(`${key}-01T00:00:00Z`));

export const buildDashboard = (
  role: DashboardRole,
  data: DashboardData,
): Omit<ProjectDashboardProps, "title" | "subtitle" | "actions" | "children"> => {
  const { money, projects, bookings, milestones } = data;
  const isPro = role === "pro" || role === "agency";
  const contractHref = (id: string) =>
    role === "admin" ? "/contracts" : `/contracts?contractId=${id}`;
  const bookingsHref = role === "admin" ? "/contracts" : "/bookings";
  const moneyHref =
    role === "admin"
      ? "/transactions"
      : role === "agency"
        ? "/finances?section=earnings"
        : role === "pro"
          ? "/settings?section=earnings"
          : "/contracts";

  // Pros see what reaches them: amounts less CoverPro's fee.
  const part = (value: number) => (isPro ? toCents(value * (1 - data.feeRate)) : value);
  const escrowTotal = isPro ? toCents(money.escrowHeld - money.escrowFees) : money.escrowHeld;

  const monthValue = (month: DashboardData["months"][number]) =>
    isPro ? toCents(month.gross - month.fees) : month.gross;
  const thisMonth = data.months.at(-1);
  const lastMonth = data.months.at(-2);
  const monthChange = (read: (month: DashboardData["months"][number]) => number) =>
    thisMonth && lastMonth ? toCents(read(thisMonth) - read(lastMonth)) : 0;
  const versusLastMonth = (change: number, total: number) =>
    change ? "vs last month" : total ? "Same as last month" : "Nothing yet";

  const releasedNet = toCents(money.released - money.releasedFees);
  const netChange = monthChange((month) => month.gross - month.fees);
  const grossChange = monthChange((month) => month.gross);
  const feeChange = monthChange((month) => month.fees);

  const moneyStats: DashboardStat[] =
    role === "client"
      ? [
          {
            id: "escrow",
            title: "Held in escrow",
            value: money.escrowHeld,
            format: "money",
            note: "Safe until you approve the work",
            href: "/contracts",
            hero: true,
          },
          {
            id: "spent",
            title: "Total spent",
            value: money.released,
            format: "money",
            change: grossChange,
            note: versusLastMonth(grossChange, money.released),
            href: "/contracts",
          },
          {
            id: "approval",
            title: "Awaiting your approval",
            value: money.escrowAwaitingApproval,
            format: "money",
            note: milestones.awaitingApproval
              ? `${plural(milestones.awaitingApproval, "milestone")} to review`
              : "Nothing to review",
            href: "/contracts",
          },
          {
            id: "refunded",
            title: "Refunded",
            value: money.refunded,
            format: "money",
            note: "From cancelled projects",
            href: "/contracts",
          },
        ]
      : isPro
        ? [
            {
              id: "escrow",
              title: "Held in escrow",
              value: escrowTotal,
              format: "money",
              note: money.escrowHeld
                ? `After fees · ${rand(money.escrowHeld)} before`
                : "Nothing in escrow yet",
              href: "/contracts",
              hero: true,
            },
            {
              id: "earned",
              title: "Total earned",
              value: releasedNet,
              format: "money",
              change: netChange,
              note: versusLastMonth(netChange, releasedNet),
              href: moneyHref,
            },
            {
              id: "approval",
              title: "Awaiting client approval",
              value: part(money.escrowAwaitingApproval),
              format: "money",
              note: milestones.awaitingApproval
                ? `${plural(milestones.awaitingApproval, "milestone")} submitted`
                : "Nothing submitted",
              href: "/contracts",
            },
            {
              id: "fees",
              title: "Platform fees paid",
              value: money.releasedFees,
              format: "money",
              note: `On ${rand(money.released)} of approved work`,
              href: moneyHref,
            },
          ]
        : [
            {
              id: "escrow",
              title: "Held in escrow",
              value: money.escrowHeld,
              format: "money",
              note: "Across every open contract",
              href: "/contracts",
              hero: true,
            },
            {
              id: "released",
              title: "Released to pros",
              value: releasedNet,
              format: "money",
              change: netChange,
              note: versusLastMonth(netChange, releasedNet),
              href: "/transactions",
            },
            {
              id: "revenue",
              title: "Platform fees earned",
              value: money.releasedFees,
              format: "money",
              change: feeChange,
              note: `${feeChange ? "vs last month · " : ""}${rand(money.escrowFees)} more in escrow`,
              href: "/transactions",
            },
            {
              id: "refunded",
              title: "Refunded to clients",
              value: money.refunded,
              format: "money",
              note: plural(projects.cancelled, "cancelled project"),
              href: "/contracts",
            },
          ];

  const pendingNote = [
    bookings.requested &&
      (role === "client"
        ? `${bookings.requested} awaiting reply`
        : isPro
          ? `${bookings.requested} to answer`
          : `${bookings.requested} requested`),
    bookings.awaitingPayment &&
      `${bookings.awaitingPayment} ${role === "client" ? "to pay" : "awaiting payment"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const projectStats: DashboardStat[] = [
    {
      id: "active",
      title: "Projects in progress",
      value: projects.active,
      format: "count",
      note: milestones.overdue
        ? `${plural(milestones.overdue, "milestone")} overdue`
        : `${plural(milestones.inProgress, "milestone")} under way`,
      href: "/contracts",
    },
    {
      id: "completed",
      title: "Projects completed",
      value: projects.completed,
      format: "count",
      note: `${milestones.completed} of ${plural(milestones.total, "milestone")} done`,
      href: "/contracts",
    },
    {
      id: "pending",
      title: "Projects pending",
      value: projects.pending,
      format: "count",
      note: pendingNote || (projects.pending ? "Not started yet" : "Nothing waiting"),
      href: bookingsHref,
    },
    {
      id: "total",
      title: "Total projects",
      value: projects.total,
      format: "count",
      note: projects.cancelled ? `${projects.cancelled} cancelled` : "None cancelled",
      href: "/contracts",
    },
  ];

  const milestoneLabel = (item: DashboardData["upcoming"][number]) => {
    if (item.state === "AWAITING_APPROVAL") {
      return role === "client" ? "Review work" : "Awaiting approval";
    }
    if (item.overdue) return "Overdue";
    return item.state === "IN_PROGRESS" ? "In progress" : "Up next";
  };
  const milestoneTone = (item: DashboardData["upcoming"][number]): DashboardMilestone["tone"] => {
    if (item.state === "AWAITING_APPROVAL") return "action";
    if (item.overdue) return "late";
    return item.state === "IN_PROGRESS" ? "active" : "queued";
  };

  const paymentLabel: Record<DashboardPayment["kind"], string> = {
    FUNDED: isPro ? "Client paid into escrow" : "Paid into escrow",
    RELEASED: isPro ? "Earned, after fees" : "Released to pro",
    REFUNDED: role === "client" ? "Refunded to you" : "Refunded to client",
  };
  const paymentSign = (kind: DashboardPayment["kind"]): DashboardPayment["sign"] => {
    if (role === "client") return kind === "FUNDED" ? "-" : kind === "REFUNDED" ? "+" : "";
    return isPro && kind === "RELEASED" ? "+" : "";
  };

  return {
    stats: [...moneyStats, ...projectStats],
    chart: {
      title: role === "client" ? "Spending" : isPro ? "Earnings" : "Released from escrow",
      caption: isPro
        ? "Approved milestones per month, after fees"
        : "Approved milestones per month",
      empty:
        role === "client"
          ? "Your spending appears here once you approve a milestone."
          : isPro
            ? "Your earnings appear here once a client approves a milestone."
            : "Released payments from the last six months appear here.",
      points: data.months.map((month) => ({
        key: month.month,
        label: monthLabel(month.month, "short"),
        full: monthLabel(month.month, "long"),
        value: monthValue(month),
      })),
    },
    progress: projects,
    escrow: {
      title: isPro ? "Your money in escrow" : "Escrow breakdown",
      note: isPro
        ? "What you receive after fees, once each milestone is approved"
        : role === "client"
          ? "Only released when you approve a milestone"
          : `Includes ${rand(money.escrowFees)} in platform fees`,
      total: escrowTotal,
      parts: [
        {
          label: role === "client" ? "Awaiting your approval" : "Awaiting client approval",
          value: part(money.escrowAwaitingApproval),
          tone: "action",
        },
        { label: "Work in progress", value: part(money.escrowInProgress), tone: "active" },
        { label: "Milestones not started", value: part(money.escrowQueued), tone: "queued" },
      ],
    },
    upcoming: {
      title: "Next milestones",
      empty: "No open milestones right now.",
      items: data.upcoming.map((item) => ({
        id: item.id,
        title: item.title,
        project: item.contractTitle,
        amount: part(item.amount),
        dueDate: item.dueDate,
        label: milestoneLabel(item),
        tone: milestoneTone(item),
        href: contractHref(item.contractId),
      })),
    },
    projects: {
      title: "Projects",
      caption: isPro ? "Amounts are what you receive, after fees" : undefined,
      empty:
        role === "client"
          ? "Book a pro and your project shows up here."
          : isPro
            ? "Accepted and paid bookings show up here."
            : "No contracts yet.",
      href: "/contracts",
      items: data.recentProjects.map((project) => ({
        ...project,
        total: part(project.total),
        held: part(project.held),
        released: part(project.released),
        href: contractHref(project.id),
      })),
    },
    payments: {
      title: "Recent payments",
      empty: "Escrow payments, releases and refunds show up here.",
      href: moneyHref,
      items: data.payments.map((payment) => ({
        id: payment.id,
        kind: payment.kind,
        label: paymentLabel[payment.kind],
        title: payment.title,
        amount:
          isPro && payment.kind === "RELEASED"
            ? toCents(payment.amount - payment.fee)
            : payment.amount,
        sign: paymentSign(payment.kind),
        date: payment.date,
        href: role === "admin" ? "/transactions" : contractHref(payment.contractId),
      })),
    },
  };
};
