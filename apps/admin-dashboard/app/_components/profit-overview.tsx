"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, ChartNoAxesColumn, ReceiptText } from "lucide-react";
import {
  Card,
  CardHead,
  DashboardSurface,
  E_OUT,
  Empty,
  formatDay,
  formatRand,
} from "@/components/ui/dashboard-kit";
import { BarsCard, StatCard } from "@/components/ui/project-dashboard";
import { formatKey } from "@/lib/workspace";

export interface ProfitData {
  feeRate: number;
  total: number;
  fees: number;
  connects: number;
  thisMonth: number;
  lastMonth: number;
  yearToDate: number;
  expected: { total: number; awaitingApproval: number; inProgress: number; queued: number };
  processed: number;
  paidToPros: number;
  averageFee: number;
  milestones: number;
  months: { month: string; fees: number; connects: number }[];
  sources: { pros: number; companies: number };
  categories: { name: string; total: number }[];
  topProjects: { id: string; title: string; parties: string; gross: number; fees: number }[];
  recent: { id: string; milestone: string; contract: string; gross: number; fee: number; date: string }[];
}

const cents = (value: number) => Math.round(value * 100) / 100;
const change = (data: ProfitData) => cents(data.thisMonth - data.lastMonth);

/** Compact version for the admin home page. */
export function ProfitStrip({ data }: { data: ProfitData }) {
  const items = [
    { label: "Profit this month", value: data.thisMonth },
    { label: "Last month", value: data.lastMonth },
    { label: "This year", value: data.yearToDate },
    { label: "Expected from escrow", value: data.expected.total },
  ];
  return (
    <section aria-label="Profit" className="cpd-swirl mb-3 rounded-[20px] p-5 shadow-[var(--cpd-shadow)] sm:mb-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div>
          <h2 className="text-sm font-medium text-[#e6cfc2]">Total profit</h2>
          <p className="mt-1 text-[40px] leading-none font-semibold tracking-[-0.04em]">{formatRand(data.total)}</p>
          <p className="mt-2 text-xs text-[#e6cfc2]">Before running costs and tax</p>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-4 lg:max-w-[640px] lg:grid-cols-4">
          {items.map((item) => (
            <div key={item.label}>
              <dt className="text-xs text-[#e6cfc2]">{item.label}</dt>
              <dd className="mt-1 text-lg font-semibold tracking-[-0.03em]">{formatRand(item.value)}</dd>
            </div>
          ))}
        </dl>
        <Link
          href="/profits"
          className="cpd-focus inline-flex h-10 items-center gap-1.5 rounded-full bg-[#fdf3ed] px-4 text-[#8a3610]"
        >
          <span className="text-sm font-semibold">Profit report</span>
          <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

function ShareBars({ items }: { items: { name: string; total: number }[] }) {
  const max = Math.max(...items.map((item) => item.total), 1);
  return (
    <ul className="mt-4 grid gap-3.5">
      {items.map((item) => (
        <li key={item.name}>
          <span className="flex justify-between gap-3 text-[13px]">
            <span className="truncate">{item.name}</span>
            <b className="font-semibold">{formatRand(item.total)}</b>
          </span>
          <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[var(--cpd-track)]">
            <motion.span
              initial={{ scaleX: 0 }}
              animate={{ scaleX: item.total / max }}
              transition={{ duration: 0.8, ease: E_OUT, delay: 0.3 }}
              className="block h-full origin-left rounded-full bg-[var(--cpd-accent)]"
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProfitOverview({ data }: { data: ProfitData }) {
  const percent = `${Math.round(data.feeRate * 100)}%`;
  const split = data.processed
    ? [
        { label: "Paid to pros and companies", value: data.paidToPros, swatch: "bg-[var(--cpd-accent-deep)]" },
        { label: "CoverPro fees", value: data.fees, swatch: "bg-[var(--cpd-accent)]" },
      ]
    : [];
  return (
    <DashboardSurface
      title="Profits"
      subtitle={`CoverPro's ${percent} fee on approved milestones${data.connects ? ", plus Connects sales" : ""}. Running costs and tax are not deducted.`}
      actions={[{ label: "Transactions", href: "/transactions", icon: ReceiptText, primary: true }]}
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-12">
        <StatCard
          stat={{ id: "total", title: "Total profit", value: data.total, format: "money", hero: true, href: "/transactions", note: data.connects ? `${formatRand(data.fees)} fees · ${formatRand(data.connects)} Connects` : `From ${data.milestones} approved ${data.milestones === 1 ? "milestone" : "milestones"}` }}
        />
        <StatCard
          stat={{ id: "month", title: "This month", value: data.thisMonth, format: "money", change: change(data), href: "/transactions", note: change(data) ? "vs last month" : "Same as last month" }}
        />
        <StatCard
          stat={{ id: "year", title: "This year", value: data.yearToDate, format: "money", href: "/transactions", note: "Since 1 January" }}
        />
        <StatCard
          stat={{ id: "expected", title: "Expected from escrow", value: data.expected.total, format: "money", href: "/contracts", note: "Earned as milestones are approved" }}
        />
      </div>
      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-12">
        <BarsCard
          className="xl:col-span-8"
          chart={{
            title: "Profit per month",
            caption: "Last 12 months",
            empty: "Profit appears here once a milestone is approved.",
            points: data.months.map((month) => ({
              key: month.month,
              label: formatKey(`${month.month}-01`, { month: "short" }),
              full: formatKey(`${month.month}-01`, { month: "long", year: "numeric" }),
              value: cents(month.fees + month.connects),
            })),
          }}
        />
        <section aria-label="Expected profit" className="cpd-swirl flex flex-col rounded-[20px] p-5 shadow-[var(--cpd-shadow)] xl:col-span-4">
          <CardHead title="Still to come" />
          <p className="mt-4 text-[34px] leading-none font-semibold tracking-[-0.035em]">{formatRand(data.expected.total)}</p>
          <p className="mt-2 text-xs text-[#e6cfc2]">Fees on money now in escrow. Lost if a project is cancelled.</p>
          <dl className="mt-auto grid gap-2.5 pt-6 text-[13px]">
            {[
              ["Awaiting client approval", data.expected.awaitingApproval],
              ["Work in progress", data.expected.inProgress],
              ["Milestones not started", data.expected.queued],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-[#f0ddd2]">{label}</dt>
                <dd className="font-semibold">{formatRand(value as number)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <Card label="Where the money goes" className="xl:col-span-4">
          <CardHead title="Where the money goes" />
          <p className="mt-3 text-2xl font-semibold tracking-[-0.035em]">{formatRand(data.processed)}</p>
          <p className="text-xs text-[var(--cpd-muted)]">Released from escrow to date</p>
          <div aria-hidden="true" className="mt-4 flex h-2.5 gap-0.5">
            {split.length ? (
              split.map((part) => (
                <span key={part.label} style={{ flexGrow: part.value }} className={`min-w-1 first:rounded-l-full last:rounded-r-full ${part.swatch}`} />
              ))
            ) : (
              <span className="flex-1 rounded-full bg-[var(--cpd-track)]" />
            )}
          </div>
          <ul className="mt-4 grid gap-2 text-[13px]">
            {split.map((part) => (
              <li key={part.label} className="flex items-center gap-2">
                <span aria-hidden="true" className={`h-3 w-3 rounded-full ${part.swatch}`} />
                <span className="flex-1">{part.label}</span>
                <b className="font-semibold">{formatRand(part.value)}</b>
              </li>
            ))}
            <li className="flex justify-between gap-2 border-t border-[var(--cpd-border)] pt-2">
              <span>Average fee per milestone</span>
              <b className="font-semibold">{formatRand(data.averageFee)}</b>
            </li>
          </ul>
        </Card>
        <Card label="Fees by category" className="flex flex-col xl:col-span-4">
          <CardHead title="Fees by category" />
          {data.categories.length ? (
            <ShareBars items={data.categories} />
          ) : (
            <Empty icon={ChartNoAxesColumn}>No fees yet.</Empty>
          )}
        </Card>
        <Card label="Fees by seller" className="xl:col-span-4">
          <CardHead title="Fees by seller" />
          <ShareBars
            items={[
              { name: "Individual pros", total: data.sources.pros },
              { name: "Companies", total: data.sources.companies },
            ]}
          />
        </Card>
        <Card label="Most profitable projects" className="flex flex-col xl:col-span-7">
          <CardHead title="Most profitable projects" href="/contracts" />
          {data.topProjects.length ? (
            <ol className="mt-3 divide-y divide-[var(--cpd-border)]">
              {data.topProjects.map((project) => (
                <li key={project.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{project.title}</span>
                    <span className="block truncate text-xs text-[var(--cpd-muted)]">{project.parties}</span>
                  </span>
                  <span className="text-right">
                    <strong className="block text-sm font-semibold">{formatRand(project.fees)}</strong>
                    <span className="text-xs text-[var(--cpd-muted)]">of {formatRand(project.gross)}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty icon={ReceiptText}>Projects show up here once a milestone is approved.</Empty>
          )}
        </Card>
        <Card label="Latest fees" className="flex flex-col xl:col-span-5">
          <CardHead title="Latest fees" href="/transactions" />
          {data.recent.length ? (
            <ul className="mt-3 divide-y divide-[var(--cpd-border)]">
              {data.recent.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{item.milestone}</span>
                    <span className="block truncate text-xs text-[var(--cpd-muted)]">
                      {item.contract} · {formatDay(item.date)}
                    </span>
                  </span>
                  <strong className="text-sm font-semibold">+{formatRand(item.fee)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={ReceiptText}>No fees yet.</Empty>
          )}
        </Card>
      </div>
    </DashboardSurface>
  );
}
