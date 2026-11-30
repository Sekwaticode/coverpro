"use client";

/**
 * Project and escrow dashboard. Presentational only: each app passes its own figures
 * (see lib/dashboard-data.ts). Kept identical in all four dashboard apps.
 */
import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  FolderOpen,
  LoaderCircle,
  Lock,
  RotateCcw,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import {
  Card,
  CardHead,
  CountUp,
  DashboardSurface,
  E_INOUT,
  E_OUT,
  E_P4,
  Empty,
  cardV,
  formatDay,
  formatRand,
  formatStat,
  type DashboardAction,
  type StatFormat,
} from "@/components/ui/dashboard-kit";

/* ------------------------------------------------------------------- types */

export interface DashboardStat {
  id: string;
  title: string;
  value: number;
  format: StatFormat;
  note: string;
  /** Change against last month, in rand. */
  change?: number;
  href: string;
  hero?: boolean;
}

export interface DashboardProject {
  id: string;
  title: string;
  counterparty: string;
  status: "PENDING" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  total: number;
  held: number;
  released: number;
  progress: number;
  href: string;
}

export interface DashboardMilestone {
  id: string;
  title: string;
  project: string;
  amount: number;
  dueDate: string;
  label: string;
  tone: "action" | "active" | "queued" | "late";
  href: string;
}

export interface DashboardPayment {
  id: string;
  kind: "FUNDED" | "RELEASED" | "REFUNDED";
  label: string;
  title: string;
  amount: number;
  sign: "+" | "-" | "";
  date: string;
  href: string;
}

export interface ProjectDashboardProps {
  title: string;
  subtitle: string;
  actions?: DashboardAction[];
  stats: DashboardStat[];
  chart: {
    title: string;
    caption: string;
    empty: string;
    points: { key: string; label: string; full: string; value: number }[];
  };
  progress: { completed: number; active: number; pending: number; cancelled: number };
  escrow: {
    title: string;
    note: string;
    total: number;
    parts: { label: string; value: number; tone: "action" | "active" | "queued" }[];
  };
  upcoming: { title: string; empty: string; items: DashboardMilestone[] };
  projects: { title: string; caption?: string; empty: string; href: string; items: DashboardProject[] };
  payments: { title: string; empty: string; href: string; items: DashboardPayment[] };
  /** Shown above the stat cards. */
  lead?: ReactNode;
  children?: ReactNode;
}

/* ------------------------------------------------------------------- cards */

export function StatCard({ stat }: { stat: DashboardStat }) {
  const { hero, change } = stat;
  const up = (change ?? 0) >= 0;
  const Trend = up ? ChevronUp : ChevronDown;
  return (
    <Card
      label={stat.title}
      lift
      className={`flex min-h-[138px] flex-col xl:col-span-3 ${hero ? "cpd-hero" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[13px] leading-snug font-medium tracking-[-0.01em] sm:text-[15px]">
          {stat.title}
        </h2>
        <Link
          href={stat.href}
          aria-label={`Open ${stat.title.toLowerCase()}`}
          className={`cpd-focus relative z-[1] grid h-8 w-8 flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 hover:rotate-45 ${
            hero
              ? "bg-white text-[var(--cpd-accent-deep)]"
              : "shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-[var(--cpd-accent)] hover:text-white"
          }`}
        >
          <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
      <p
        title={stat.format === "money" ? formatRand(stat.value) : undefined}
        className="mt-auto mb-1.5 pt-3 text-[24px] leading-none font-semibold tracking-[-0.04em] sm:text-[32px]"
      >
        <CountUp value={stat.value} format={stat.format} />
      </p>
      <p
        className={`text-[11px] leading-snug sm:text-xs ${hero ? "text-[#fde3d3]" : "text-[var(--cpd-muted)]"}`}
      >
        {change ? (
          <span className="mr-1.5 inline-flex items-center gap-0.5 rounded-[5px] px-1 text-[10.5px] leading-4 font-semibold shadow-[inset_0_0_0_1px_currentColor]">
            <Trend aria-hidden="true" className="h-2.5 w-2.5" strokeWidth={2.6} />
            <span className="sr-only">{up ? "Up" : "Down"} </span>
            {formatStat(Math.abs(change), "money")}
          </span>
        ) : null}
        {stat.note}
      </p>
    </Card>
  );
}

export function BarsCard({ chart, className = "xl:col-span-7" }: { chart: ProjectDashboardProps["chart"]; className?: string }) {
  const { points } = chart;
  const [selected, setSelected] = useState(points.length - 1);
  const tipId = useId();
  const max = Math.max(...points.map((point) => point.value), 0);
  return (
    <Card label={chart.title} className={`flex flex-col ${className}`}>
      <CardHead title={chart.title} />
      <p className="mt-1 text-xs text-[var(--cpd-muted)]">{chart.caption}</p>
      {max === 0 ? (
        <Empty icon={CalendarClock}>{chart.empty}</Empty>
      ) : (
        <ol
          style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
          className="mt-9 grid min-h-[190px] flex-1"
        >
          {points.map((point, index) => {
            const height = point.value > 0 ? Math.max((point.value / max) * 100, 5) : 0;
            const on = index === selected;
            return (
              <li key={point.key} className="grid min-w-0 grid-rows-[1fr_auto] gap-2">
                <button
                  type="button"
                  aria-label={`${point.full}: ${formatRand(point.value)}`}
                  aria-pressed={on}
                  onPointerEnter={() => setSelected(index)}
                  onFocus={() => setSelected(index)}
                  onClick={() => setSelected(index)}
                  className="cpd-focus relative h-full w-full cursor-pointer border-b border-[var(--cpd-border)]"
                >
                  <span className="absolute inset-x-0 bottom-0 mx-auto block h-full w-[70%] max-w-[46px] overflow-hidden rounded-t-[14px]">
                    <motion.span
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.9, ease: E_P4, delay: 0.3 + index * 0.06 }}
                      style={{ height: height ? `${height}%` : 4 }}
                      className={`absolute inset-x-0 bottom-0 origin-bottom rounded-t-[14px] transition-colors duration-200 ${
                        height === 0
                          ? "bg-[var(--cpd-track)]"
                          : on
                            ? "bg-[var(--cpd-accent-deep)]"
                            : "bg-[var(--cpd-accent)]"
                      }`}
                    />
                  </span>
                  {on ? (
                    <motion.span
                      layoutId={tipId}
                      aria-hidden="true"
                      transition={{ duration: 0.35, ease: E_OUT }}
                      style={{ bottom: `calc(${height}% + 8px)` }}
                      className="pointer-events-none absolute inset-x-0 z-[2] mx-auto flex w-0 justify-center"
                    >
                      <span className="rounded-[7px] bg-[var(--cpd-fg)] px-2 py-[3px] text-[11px] font-semibold whitespace-nowrap text-white">
                        {formatStat(point.value, "money")}
                      </span>
                    </motion.span>
                  ) : null}
                </button>
                <span
                  aria-hidden="true"
                  className={`text-center text-xs ${on ? "font-semibold" : "text-[var(--cpd-muted)]"}`}
                >
                  {point.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function GaugeCard({ progress }: { progress: ProjectDashboardProps["progress"] }) {
  const raw = useId();
  const patternId = `cpd-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const total = progress.completed + progress.active + progress.pending;
  const share = (value: number) => (total ? (value / total) * 100 : 0);
  const percent = Math.round(share(progress.completed));
  const segments = [
    { key: "completed", value: progress.completed, stroke: "var(--cpd-accent)", before: 0 },
    { key: "active", value: progress.active, stroke: "var(--cpd-accent-deep)", before: progress.completed },
    {
      key: "pending",
      value: progress.pending,
      stroke: `url(#${patternId})`,
      before: progress.completed + progress.active,
    },
  ];
  const path = "M32 120a98 98 0 0 1 196 0";
  return (
    <Card label="Project progress" className="flex flex-col xl:col-span-5">
      <CardHead title="Project progress" />
      <div className="relative mx-auto mt-4 grid w-full max-w-[270px] flex-1 place-items-end">
        <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
          <defs>
            <pattern id={patternId} patternUnits="userSpaceOnUse" width="8" height="8">
              <rect width="8" height="8" style={{ fill: "var(--cpd-card)" }} />
              <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: "var(--cpd-hatch)", strokeWidth: 2 }} />
            </pattern>
          </defs>
          <path d={path} pathLength={100} fill="none" strokeWidth={40} style={{ stroke: "var(--cpd-track)" }} />
          {[...segments].reverse().map((segment, index) => {
            const length = Math.max(share(segment.value) - 0.8, 0);
            return (
              <motion.path
                key={segment.key}
                d={path}
                pathLength={100}
                fill="none"
                strokeWidth={40}
                style={{ stroke: segment.stroke }}
                initial={{ strokeDasharray: "0 200", strokeDashoffset: 0, opacity: 0 }}
                animate={{
                  strokeDasharray: `${length} 200`,
                  strokeDashoffset: -share(segment.before),
                  opacity: length > 0 ? 1 : 0,
                }}
                transition={{ duration: 1.1, ease: E_INOUT, delay: 0.3 + index * 0.08 }}
              />
            );
          })}
        </svg>
        <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
          <span className="text-[40px] leading-none font-semibold tracking-[-0.05em]">{percent}%</span>
          <span className="mt-1 text-xs text-[var(--cpd-muted)]">
            {total ? `${progress.completed} of ${total} completed` : "No projects yet"}
          </span>
        </p>
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-[var(--cpd-muted)]">
        {[
          { label: "Completed", value: progress.completed, swatch: "bg-[var(--cpd-accent)]" },
          { label: "In progress", value: progress.active, swatch: "bg-[var(--cpd-accent-deep)]" },
          { label: "Pending", value: progress.pending, swatch: "cpd-hatch" },
        ].map((item) => (
          <li key={item.label} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-3.5 w-3.5 rounded-full ${item.swatch}`} />
            {item.label}
            <strong className="font-semibold text-[var(--cpd-fg)]">{item.value}</strong>
          </li>
        ))}
        {progress.cancelled ? (
          <li>
            Cancelled <strong className="font-semibold text-[var(--cpd-fg)]">{progress.cancelled}</strong>
          </li>
        ) : null}
      </ul>
    </Card>
  );
}

const ESCROW_TONE = {
  action: "bg-[#f7c3a3]",
  active: "bg-[#e77840]",
  queued: "cpd-hatch-dark",
} as const;

function EscrowCard({ escrow }: { escrow: ProjectDashboardProps["escrow"] }) {
  const shown = escrow.parts.filter((part) => part.value > 0);
  return (
    <motion.section
      variants={cardV}
      aria-label={escrow.title}
      className="cpd-swirl flex min-h-[250px] min-w-0 flex-col rounded-[20px] p-5 shadow-[var(--cpd-shadow)] xl:col-span-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-medium tracking-[-0.02em]">{escrow.title}</h2>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#fdf3ed] text-[#8a3610]">
          <Lock aria-hidden="true" className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-4 text-[34px] leading-none font-semibold tracking-[-0.035em]">
        {formatRand(escrow.total)}
      </p>
      <p className="mt-2 text-xs text-[#e6cfc2]">{escrow.note}</p>
      <div aria-hidden="true" className="mt-5 flex h-2.5 gap-0.5">
        {shown.length ? (
          shown.map((part, index) => (
            <motion.span
              key={part.label}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.8, ease: E_OUT, delay: 0.4 + index * 0.1 }}
              style={{ flexGrow: part.value }}
              className={`min-w-1.5 origin-left first:rounded-l-full last:rounded-r-full ${ESCROW_TONE[part.tone]}`}
            />
          ))
        ) : (
          <span className="flex-1 rounded-full bg-white/12" />
        )}
      </div>
      <dl className="mt-auto grid gap-2.5 pt-5 text-[13px]">
        {escrow.parts.map((part) => (
          <div key={part.label} className="flex items-center gap-2.5">
            <dt className="flex min-w-0 flex-1 items-center gap-2.5 text-[#f0ddd2]">
              <span aria-hidden="true" className={`h-3 w-3 flex-none rounded-full ${ESCROW_TONE[part.tone]}`} />
              <span className="truncate">{part.label}</span>
            </dt>
            <dd className="font-semibold">{formatRand(part.value)}</dd>
          </div>
        ))}
      </dl>
    </motion.section>
  );
}

const MILESTONE_TONE = {
  action: "bg-[var(--cpd-accent-deep)] text-white",
  active: "bg-[var(--cpd-soft)] text-[var(--cpd-text)]",
  queued: "bg-[#f4f1ef] text-[#66625e]",
  late: "bg-[#fdeceb] text-[#a83232]",
} as const;

function UpcomingCard({ upcoming }: { upcoming: ProjectDashboardProps["upcoming"] }) {
  return (
    <Card label={upcoming.title} className="flex flex-col xl:col-span-7">
      <CardHead title={upcoming.title} />
      {upcoming.items.length ? (
        <ul className="mt-3 grid gap-0.5">
          {upcoming.items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="cpd-focus -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-[#fdf7f3]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-[var(--cpd-muted)]">
                    {item.project} · due {formatDay(item.dueDate)}
                  </span>
                </span>
                <span className="grid flex-none justify-items-end gap-1">
                  <strong className="text-sm font-semibold">{formatRand(item.amount)}</strong>
                  <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${MILESTONE_TONE[item.tone]}`}>
                    {item.label}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={CalendarClock}>{upcoming.empty}</Empty>
      )}
    </Card>
  );
}

const PROJECT_STATUS = {
  PENDING: { label: "Pending", icon: CircleDashed, tone: "text-[#66625e] bg-[#f4f1ef]" },
  ACTIVE: { label: "In progress", icon: LoaderCircle, tone: "text-[var(--cpd-text)] bg-[var(--cpd-soft)]" },
  COMPLETED: { label: "Completed", icon: CircleCheck, tone: "text-white bg-[var(--cpd-accent-deep)]" },
  CANCELLED: { label: "Cancelled", icon: CircleX, tone: "text-[#a83232] bg-[#fdeceb]" },
} as const;

function ProjectsCard({ projects }: { projects: ProjectDashboardProps["projects"] }) {
  return (
    <Card label={projects.title} className="flex flex-col xl:col-span-7">
      <CardHead title={projects.title} href={projects.href} />
      {projects.caption ? <p className="mt-1 text-xs text-[var(--cpd-muted)]">{projects.caption}</p> : null}
      {projects.items.length ? (
        <ul className="mt-3 grid gap-1">
          {projects.items.map((project) => {
            const status = PROJECT_STATUS[project.status];
            const StatusIcon = status.icon;
            return (
              <li key={project.id}>
                <Link
                  href={project.href}
                  className="cpd-focus -mx-2 block rounded-xl px-2 py-2.5 transition-colors hover:bg-[#fdf7f3]"
                >
                  <span className="flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{project.title}</span>
                      <span className="block truncate text-xs text-[var(--cpd-muted)]">{project.counterparty}</span>
                    </span>
                    <span className={`inline-flex flex-none items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${status.tone}`}>
                      <StatusIcon aria-hidden="true" className="h-3 w-3" />
                      {status.label}
                    </span>
                  </span>
                  <span
                    role="img"
                    aria-label={`${project.progress}% of milestones completed`}
                    className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--cpd-track)]"
                  >
                    <motion.span
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: project.progress / 100 }}
                      transition={{ duration: 0.9, ease: E_OUT, delay: 0.5 }}
                      className="block h-full origin-left rounded-full bg-[var(--cpd-accent)]"
                    />
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-[var(--cpd-muted)]">
                    <span>Total <b className="font-semibold text-[var(--cpd-fg)]">{formatRand(project.total)}</b></span>
                    <span>In escrow <b className="font-semibold text-[var(--cpd-fg)]">{formatRand(project.held)}</b></span>
                    <span>Released <b className="font-semibold text-[var(--cpd-fg)]">{formatRand(project.released)}</b></span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon={FolderOpen}>{projects.empty}</Empty>
      )}
    </Card>
  );
}

const PAYMENT_ICON: Record<DashboardPayment["kind"], LucideIcon> = {
  FUNDED: ShieldCheck,
  RELEASED: ArrowDownLeft,
  REFUNDED: RotateCcw,
};

function PaymentsCard({ payments }: { payments: ProjectDashboardProps["payments"] }) {
  return (
    <Card label={payments.title} className="flex flex-col xl:col-span-5">
      <CardHead title={payments.title} href={payments.href} />
      {payments.items.length ? (
        <ul className="mt-3 grid gap-0.5">
          {payments.items.map((payment) => {
            const Icon = PAYMENT_ICON[payment.kind];
            return (
              <li key={payment.id}>
                <Link
                  href={payment.href}
                  className="cpd-focus -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-[#fdf7f3]"
                >
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--cpd-soft)] text-[var(--cpd-text)]">
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{payment.title}</span>
                    <span className="block truncate text-xs text-[var(--cpd-muted)]">
                      {payment.label} · {formatDay(payment.date)}
                    </span>
                  </span>
                  <strong className="flex-none text-sm font-semibold">
                    {payment.sign === "-" ? "−" : payment.sign}
                    {formatRand(payment.amount)}
                  </strong>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon={Clock}>{payments.empty}</Empty>
      )}
    </Card>
  );
}

/* --------------------------------------------------------------- component */

export function ProjectDashboard(props: ProjectDashboardProps) {
  return (
    <>
      <DashboardSurface title={props.title} subtitle={props.subtitle} actions={props.actions}>
        {props.lead}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-12">
          {props.stats.map((stat) => (
            <StatCard key={stat.id} stat={stat} />
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-12">
          <BarsCard chart={props.chart} />
          <GaugeCard progress={props.progress} />
          <EscrowCard escrow={props.escrow} />
          <UpcomingCard upcoming={props.upcoming} />
          <ProjectsCard projects={props.projects} />
          <PaymentsCard payments={props.payments} />
        </div>
      </DashboardSurface>
      {props.children}
    </>
  );
}
