"use client";

import { useId, useState, type PointerEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ChartNoAxesColumn, Download, Users } from "lucide-react";
import {
  Card,
  CardHead,
  DashboardError,
  DashboardSkeleton,
  DashboardSurface,
  E_OUT,
  Empty,
  PersonAvatar,
  PillButton,
  Segments,
  formatRand,
  formatStat,
} from "@/components/ui/dashboard-kit";
import type { DashboardRole } from "@/lib/dashboard-data";
import { addDays, formatKey, type AnalyticsData, type Kpi } from "@/lib/workspace";
import { useWorkspaceApi } from "@/lib/workspace-api";

type Range = "30" | "90" | "365";

const RANGE_LABEL: Record<Range, string> = { 30: "30 days", 90: "90 days", 365: "12 months" };
/** Dark to light, largest share first; the last one is always "Other". */
const SHADES = ["#8a3610", "#dd5c1b", "#f0a67c", "#b9a79b", "#e6d6cb"];

const shortDay = (key: string) => formatKey(key, { day: "numeric", month: "short" });

function Sparkline({ values, light }: { values: number[]; light?: boolean }) {
  const max = Math.max(...values, 1);
  const last = Math.max(values.length - 1, 1);
  const path = values
    .map((value, index) => `${index ? "L" : "M"}${(index / last) * 100} ${22 - (value / max) * 20}`)
    .join(" ");
  return (
    <svg aria-hidden="true" viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-3 h-6 w-full">
      <path
        d={path}
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        stroke={light ? "#fff" : "var(--cpd-accent)"}
      />
    </svg>
  );
}

function KpiCard({
  title,
  kpi,
  format,
  hero,
  hint,
}: {
  title: string;
  kpi: Kpi;
  format: (value: number) => string;
  hero?: boolean;
  hint: string;
}) {
  const change = kpi.value !== null && kpi.previous !== null ? kpi.value - kpi.previous : null;
  return (
    <Card label={title} className={`flex flex-col ${hero ? "cpd-hero" : ""}`}>
      <h2 className="text-[13px] font-medium sm:text-sm">{title}</h2>
      <p className="mt-2 text-2xl font-semibold tracking-[-0.035em] sm:text-[28px]">
        {kpi.value === null ? "–" : format(kpi.value)}
      </p>
      <p className={`mt-1 text-[11px] sm:text-xs ${hero ? "text-[#fde3d3]" : "text-[var(--cpd-muted)]"}`}>
        {kpi.value === null
          ? hint
          : change === null
            ? "No earlier figure to compare"
            : change === 0
              ? "Same as the period before"
              : `${change > 0 ? "Up" : "Down"} ${format(Math.abs(change))} on the period before`}
      </p>
      {kpi.spark ? <Sparkline values={kpi.spark} light={hero} /> : null}
    </Card>
  );
}

function TrendChart({ trend, title }: { trend: AnalyticsData["trend"]; title: string }) {
  const gradient = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { points, bucketDays } = trend;
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 220;
  const PAD = { left: 52, right: 12, top: 12, bottom: 28 };
  const peak = Math.max(...points.map((point) => Math.max(point.current, point.previous)), 0);
  // Round the top of the scale up to 1, 2, 2.5 or 5 of a power of ten.
  const power = 10 ** Math.floor(Math.log10(peak || 1));
  const top = [1, 2, 2.5, 5, 10].map((step) => step * power).find((step) => step >= peak) ?? peak;
  const x = (index: number) =>
    PAD.left + (index / Math.max(points.length - 1, 1)) * (W - PAD.left - PAD.right);
  const y = (value: number) => H - PAD.bottom - (value / (top || 1)) * (H - PAD.top - PAD.bottom);
  const line = (key: "current" | "previous") =>
    points.map((point, index) => `${index ? "L" : "M"}${x(index)} ${y(point[key])}`).join(" ");
  const label = (index: number) => {
    const from = points[index]!.from;
    return bucketDays === 1 ? shortDay(from) : `${shortDay(from)} – ${shortDay(addDays(from, bucketDays - 1))}`;
  };
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    const index = Math.round(((at - PAD.left) / (W - PAD.left - PAD.right)) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, index)));
  };
  const ticks = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  return (
    <>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--cpd-muted)]">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-4 bg-[var(--cpd-accent)]" /> This period
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-[#a08f84]" /> Period before
        </li>
      </ul>
      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={title}
          className="h-auto w-full touch-pan-y"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#dd5c1b" stopOpacity="0.18" />
              <stop offset="1" stopColor="#dd5c1b" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((step) => (
            <g key={step}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(top * step)} y2={y(top * step)} stroke="var(--cpd-border)" />
              <text x={PAD.left - 8} y={y(top * step) + 4} textAnchor="end" fontSize="11" fill="var(--cpd-muted)">
                {top * step >= 10_000 ? `R${(top * step) / 1000}K` : formatRand(top * step)}
              </text>
            </g>
          ))}
          {ticks.map((index, at) => (
            <text
              key={`${index}-${at}`}
              x={x(index)}
              y={H - 8}
              textAnchor={at === 0 ? "start" : at === 2 ? "end" : "middle"}
              fontSize="11"
              fill="var(--cpd-muted)"
            >
              {shortDay(points[index]!.from)}
            </text>
          ))}
          <path d={`${line("current")} L${x(points.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`} fill={`url(#${gradient})`} />
          <path d={line("previous")} fill="none" stroke="#a08f84" strokeWidth={2} strokeDasharray="5 5" />
          <motion.path
            d={line("current")}
            fill="none"
            stroke="var(--cpd-accent)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1, ease: E_OUT }}
          />
          {hover !== null ? (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="#a08f84" />
              <circle cx={x(hover)} cy={y(points[hover]!.current)} r={5} fill="var(--cpd-accent)" stroke="#fff" strokeWidth={2} />
            </g>
          ) : null}
        </svg>
        {hover !== null ? (
          <div
            style={{ left: `${(x(hover) / W) * 100}%` }}
            className={`pointer-events-none absolute top-0 rounded-lg bg-[var(--cpd-fg)] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-white ${hover > points.length / 2 ? "-translate-x-[calc(100%+10px)]" : "translate-x-2.5"}`}
          >
            <b className="block">{label(hover)}</b>
            <span className="block">This period {formatRand(points[hover]!.current)}</span>
            <span className="block text-white/75">Before {formatRand(points[hover]!.previous)}</span>
          </div>
        ) : null}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr><th>Dates</th><th>This period</th><th>Period before</th></tr>
        </thead>
        <tbody>
          {points.map((point, index) => (
            <tr key={point.from}>
              <td>{label(index)}</td><td>{formatRand(point.current)}</td><td>{formatRand(point.previous)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Donut({ items }: { items: AnalyticsData["categories"] }) {
  const total = items.reduce((sum, item) => sum + item.total, 0);
  const gap = items.length > 1 ? 1 : 0;
  const arcs = items.map((item, index) => ({
    ...item,
    share: (item.total / total) * 100,
    start: (items.slice(0, index).reduce((sum, before) => sum + before.total, 0) / total) * 100,
  }));
  return (
    <div className="mt-4 flex flex-1 flex-col justify-center gap-5">
      <div className="relative mx-auto w-44">
        <svg aria-hidden="true" viewBox="0 0 120 120" className="w-full -rotate-90">
          {arcs.map((arc, index) => (
            <motion.circle
              key={arc.name}
              cx="60"
              cy="60"
              r="46"
              fill="none"
              strokeWidth="20"
              pathLength={100}
              stroke={SHADES[index]}
              initial={{ strokeDasharray: "0 100" }}
              animate={{ strokeDasharray: `${Math.max(arc.share - gap, 0.5)} 100` }}
              strokeDashoffset={-arc.start}
              transition={{ duration: 0.9, ease: E_OUT }}
            />
          ))}
        </svg>
        <p className="absolute inset-0 grid place-items-center content-center text-center">
          <span className="text-lg font-semibold tracking-[-0.03em]">{formatStat(total, "money")}</span>
          <span className="text-[11px] text-[var(--cpd-muted)]">total</span>
        </p>
      </div>
      <ul className="grid gap-2 text-[13px]">
        {arcs.map((arc, index) => (
          <li key={arc.name} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 flex-none rounded-full" style={{ background: SHADES[index] }} />
            <span className="min-w-0 flex-1 truncate">{arc.name}</span>
            <span className="text-[var(--cpd-muted)]">{Math.round(arc.share)}%</span>
            <b className="font-semibold">{formatStat(arc.total, "money")}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Heatmap({ heat }: { heat: AnalyticsData["heat"] }) {
  const max = Math.max(...heat.map((day) => day.count), 1);
  const total = heat.reduce((sum, day) => sum + day.count, 0);
  const level = (count: number) => (count ? Math.ceil((count / max) * 4) : 0);
  const shade = ["#f6ebe4", "#f7cdb3", "#f0a67c", "#dd5c1b", "#8a3610"];
  return (
    <>
      <p className="mt-1 text-xs text-[var(--cpd-muted)]">
        {total} {total === 1 ? "action" : "actions"} in 20 weeks: projects started, work submitted and approved
      </p>
      <div role="img" aria-label={`${total} actions over the last 20 weeks`} className="mt-4 grid grid-flow-col grid-cols-[repeat(20,minmax(0,1fr))] grid-rows-[repeat(7,minmax(0,1fr))] gap-[3px]">
        {heat.map((day) => (
          <span
            key={day.date}
            title={`${shortDay(day.date)}: ${day.count}`}
            style={{ background: shade[level(day.count)] }}
            className="aspect-square rounded-[3px] hover:ring-2 hover:ring-[var(--cpd-fg)]"
          />
        ))}
      </div>
      <p className="mt-3 flex items-center justify-end gap-1 text-[11px] text-[var(--cpd-muted)]">
        Less
        {shade.map((color) => (
          <span key={color} aria-hidden="true" style={{ background: color }} className="h-2.5 w-2.5 rounded-[3px]" />
        ))}
        More
      </p>
    </>
  );
}

const csvCell = (value: string | number) => {
  // A leading =, +, - or @ would run as a formula in a spreadsheet.
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return `"${text.replaceAll('"', '""')}"`;
};

const downloadCsv = (data: AnalyticsData, moneyTitle: string) => {
  const rows: (string | number)[][] = [
    ["Figure", "This period", "Period before"],
    ...Object.entries(data.kpis).map(([name, kpi]) => [
      name === "money" ? moneyTitle : name,
      kpi.value ?? "",
      kpi.previous ?? "",
    ]),
    [],
    ["From", `${moneyTitle} (R)`, "Period before (R)"],
    ...data.trend.points.map((point) => [point.from, point.current, point.previous]),
    [],
    ["Category", "Total (R)"],
    ...data.categories.map((item) => [item.name, item.total]),
  ];
  const url = URL.createObjectURL(
    new Blob([`﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`], { type: "text/csv" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `coverpro-analytics-${data.days}-days.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

export function ProjectAnalytics({ role }: { role: DashboardRole }) {
  const { request, ready } = useWorkspaceApi();
  const [range, setRange] = useState<Range>("90");
  const { data, error, refetch } = useQuery({
    queryKey: ["workspace-analytics", role, range],
    enabled: ready,
    placeholderData: keepPreviousData,
    queryFn: () => request<AnalyticsData>(`/workspace/analytics?days=${range}`),
  });

  if (!data) {
    return error ? (
      <DashboardError message={error.message} onRetry={() => void refetch()} />
    ) : (
      <DashboardSkeleton />
    );
  }

  const isPro = role === "pro" || role === "agency";
  const moneyTitle = role === "client" ? "Spent" : isPro ? "Earned after fees" : "Released from escrow";
  const { kpis } = data;
  const count = (value: number) => String(value);
  const percent = (value: number) => `${value}%`;
  const days = (value: number) => `${value} ${value === 1 ? "day" : "days"}`;
  const money = (value: number) => formatStat(value, "money");

  return (
    <DashboardSurface
      title="Analytics"
      subtitle="How the work and the money are moving, against the period before."
      controls={
        <PillButton onClick={() => downloadCsv(data, moneyTitle)}>
          <Download aria-hidden="true" className="h-[18px] w-[18px]" /> Export CSV
        </PillButton>
      }
    >
      <div className="mb-4">
        <Segments<Range>
          label="Date range"
          value={range}
          onChange={setRange}
          options={(Object.keys(RANGE_LABEL) as Range[]).map((id) => ({ id, label: RANGE_LABEL[id] }))}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard hero title={moneyTitle} kpi={kpis.money} format={money} hint="" />
        <KpiCard title="Milestones completed" kpi={kpis.milestones} format={count} hint="" />
        <KpiCard title="New projects" kpi={kpis.newProjects} format={count} hint="" />
        <KpiCard title="Average project" kpi={kpis.averageProject} format={money} hint="No new projects" />
        <KpiCard title="Delivered on time" kpi={kpis.onTime} format={percent} hint="No milestones completed" />
        <KpiCard
          title={role === "client" ? "Your approval time" : "Client approval time"}
          kpi={kpis.approvalDays}
          format={days}
          hint="No work approved"
        />
        <KpiCard title="Bookings paid for" kpi={kpis.bookingRate} format={percent} hint="No booking requests" />
        <Card label="Projects per person" className="flex flex-col">
          <h2 className="text-[13px] font-medium sm:text-sm">
            {role === "client" ? "People you work with" : role === "admin" ? "Busiest accounts" : "Clients"}
          </h2>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.035em] sm:text-[28px]">{data.top.length}</p>
          <p className="mt-1 text-[11px] text-[var(--cpd-muted)] sm:text-xs">In the top list below</p>
        </Card>
      </div>
      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-3">
        <Card label="Trend" className="xl:col-span-2">
          <CardHead title={moneyTitle} />
          <TrendChart trend={data.trend} title={`${moneyTitle}, last ${RANGE_LABEL[range]}`} />
        </Card>
        <Card label="By category" className="flex flex-col">
          <CardHead title="By category" />
          {data.categories.length ? (
            <Donut items={data.categories} />
          ) : (
            <Empty icon={ChartNoAxesColumn}>Nothing released in this period.</Empty>
          )}
        </Card>
        <Card label="Activity" className="xl:col-span-2">
          <CardHead title="Activity" />
          <Heatmap heat={data.heat} />
        </Card>
        <Card label="Top list" className="flex flex-col">
          <CardHead title={role === "client" ? "Most hired" : isPro ? "Best clients" : "Top accounts"} />
          <p className="mt-1 text-xs text-[var(--cpd-muted)]">All time, by money released</p>
          {data.top.length ? (
            <ol className="mt-3 grid gap-3">
              {data.top.map((person) => (
                <li key={`${person.group}-${person.id}`} className="flex items-center gap-3">
                  <PersonAvatar name={person.name} src={person.avatarUrl} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{person.name}</span>
                    <span className="block text-xs text-[var(--cpd-muted)]">
                      {role === "admin" ? `${person.group} · ` : ""}
                      {person.projects} {person.projects === 1 ? "project" : "projects"}
                    </span>
                  </span>
                  <strong className="text-sm font-semibold">{formatStat(person.released, "money")}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <Empty icon={Users}>Nobody here yet.</Empty>
          )}
        </Card>
      </div>
    </DashboardSurface>
  );
}
