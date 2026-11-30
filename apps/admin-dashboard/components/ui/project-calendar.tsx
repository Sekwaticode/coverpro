"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, Check, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Card,
  CardHead,
  DashboardError,
  DashboardSkeleton,
  DashboardSurface,
  E_OUT,
  PillButton,
} from "@/components/ui/dashboard-kit";
import type { DashboardRole } from "@/lib/dashboard-data";
import {
  addDays,
  contractHref,
  daysBetween,
  formatKey,
  todayKey,
  type CalendarEvent,
  type CalendarKind,
} from "@/lib/workspace";
import { useWorkspaceApi } from "@/lib/workspace-api";

const KINDS: Record<CalendarKind, { label: string; color: string }> = {
  MILESTONE: { label: "Milestone due", color: "#c14d14" },
  BOOKING: { label: "Booking start", color: "#7a2f0d" },
  PAYMENT: { label: "Payment", color: "#8a6508" },
  MEETING: { label: "Video call", color: "#5b6470" },
  TASK: { label: "Task", color: "#8d5f48" },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const timeFormat = new Intl.DateTimeFormat("en-ZA", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Johannesburg",
});

const monthStart = (key: string) => `${key.slice(0, 7)}-01`;
const shiftMonth = (key: string, by: number) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1 + by, 1)).toISOString().slice(0, 10);
};
/** Monday = 0. */
const weekday = (key: string) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;

const eventHref = (role: DashboardRole, event: CalendarEvent) => {
  if (event.kind === "TASK") return "/board";
  if (event.kind === "BOOKING") return role === "admin" ? "/contracts" : "/bookings";
  return event.contractId ? contractHref(role, event.contractId) : "/contracts";
};

export function ProjectCalendar({ role }: { role: DashboardRole }) {
  const { request, ready } = useWorkspaceApi();
  const today = todayKey();
  const [month, setMonth] = useState(() => monthStart(today));
  const [selected, setSelected] = useState(today);
  const [hidden, setHidden] = useState<CalendarKind[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);

  const gridStart = addDays(month, -weekday(month));
  const nextMonth = shiftMonth(month, 1);
  const weeks = Math.ceil(daysBetween(gridStart, nextMonth) / 7);
  const gridEnd = addDays(gridStart, weeks * 7 - 1);
  const load = (from: string, to: string) => () =>
    request<CalendarEvent[]>(`/workspace/calendar?from=${from}&to=${to}`);

  const { data: events, error, refetch } = useQuery({
    queryKey: ["workspace-calendar", role, gridStart, gridEnd],
    enabled: ready,
    placeholderData: keepPreviousData,
    queryFn: load(gridStart, gridEnd),
  });
  const { data: ahead } = useQuery({
    queryKey: ["workspace-calendar", role, "upcoming", today],
    enabled: ready,
    queryFn: load(today, addDays(today, 60)),
  });

  if (!events) {
    return error ? (
      <DashboardError message={error.message} onRetry={() => void refetch()} />
    ) : (
      <DashboardSkeleton />
    );
  }

  const byDay = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    if (hidden.includes(event.kind)) continue;
    byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
  }
  const agenda = byDay.get(selected) ?? [];
  const upcoming = (ahead ?? [])
    .filter((event) => !event.done && !hidden.includes(event.kind))
    .slice(0, 6);

  const goTo = (key: string) => {
    setMonth(monthStart(key));
    setSelected(key);
  };
  const step = (by: number) => {
    const target = shiftMonth(month, by);
    setMonth(target);
    setSelected(target === monthStart(today) ? today : target);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!by) return;
    event.preventDefault();
    const key = addDays(selected, by);
    goTo(key);
    window.setTimeout(
      () => gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${key}"]`)?.focus(),
      30,
    );
  };

  return (
    <DashboardSurface
      title="Calendar"
      subtitle="Milestones, bookings, payments, calls and your own tasks."
      controls={
        <PillButton onClick={() => goTo(today)}>
          <CalendarDays aria-hidden="true" className="h-[18px] w-[18px]" /> Today
        </PillButton>
      }
    >
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(270px,1fr)]">
        <Card label="Month" className="xl:row-span-2">
          <div className="flex items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-[21px] font-semibold tracking-[-0.03em]">
              {formatKey(month, { month: "long", year: "numeric" })}
            </h2>
            <div className="flex gap-2">
              {[
                { by: -1, label: "Previous month", icon: ChevronLeft },
                { by: 1, label: "Next month", icon: ChevronRight },
              ].map(({ by, label, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  onClick={() => step(by)}
                  className="cpd-focus grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-[var(--cpd-track)] transition-colors hover:bg-[var(--cpd-soft)]"
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>
          <div aria-hidden="true" className="mt-4 mb-2 grid grid-cols-7 gap-1">
            {WEEKDAYS.map((day) => (
              <span key={day} className="text-center text-xs font-semibold text-[var(--cpd-muted)]">{day}</span>
            ))}
          </div>
          <div ref={gridRef} onKeyDown={onKeyDown} className="grid auto-rows-[52px] grid-cols-7 gap-1 md:auto-rows-[minmax(88px,auto)] md:gap-1.5">
            {Array.from({ length: weeks * 7 }, (_, index) => {
              const key = addDays(gridStart, index);
              const list = byDay.get(key) ?? [];
              const outside = key.slice(0, 7) !== month.slice(0, 7);
              const on = key === selected;
              const isToday = key === today;
              return (
                <button
                  key={key}
                  type="button"
                  data-date={key}
                  aria-pressed={on}
                  tabIndex={on ? 0 : -1}
                  aria-label={`${formatKey(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${isToday ? ", today" : ""}, ${list.length || "no"} event${list.length === 1 ? "" : "s"}`}
                  onClick={() => goTo(key)}
                  className={`cpd-focus flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-[13px] p-1 text-left transition-[background-color,box-shadow] duration-200 md:items-stretch md:p-1.5 ${
                    on
                      ? "bg-white shadow-[inset_0_0_0_2px_var(--cpd-accent)]"
                      : outside
                        ? "hover:bg-[var(--cpd-soft)]"
                        : "bg-[#fbf5f1] hover:bg-[var(--cpd-soft)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-7 w-7 flex-none place-items-center rounded-full text-[13px] font-semibold ${
                      isToday ? "bg-[#c14d14] text-white" : outside ? "text-[#a39b95]" : ""
                    }`}
                  >
                    {Number(key.slice(8))}
                  </span>
                  <span aria-hidden="true" className="flex gap-1 md:hidden">
                    {list.slice(0, 3).map((event) => (
                      <span key={event.id} className="h-1.5 w-1.5 rounded-full" style={{ background: KINDS[event.kind].color }} />
                    ))}
                  </span>
                  <span aria-hidden="true" className="hidden min-w-0 flex-col gap-1 md:flex">
                    {list.slice(0, 2).map((event) => (
                      <span
                        key={event.id}
                        style={{
                          color: event.late ? "#a83232" : KINDS[event.kind].color,
                          background: `color-mix(in srgb, ${event.late ? "#a83232" : KINDS[event.kind].color} 12%, white)`,
                        }}
                        className={`block truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${event.done && event.kind !== "PAYMENT" ? "line-through opacity-75" : ""}`}
                      >
                        {event.title}
                      </span>
                    ))}
                    {list.length > 2 ? (
                      <span className="px-1.5 text-[11px] font-semibold text-[var(--cpd-muted)]">+{list.length - 2} more</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div role="group" aria-label="Show on the calendar" className="mt-4 flex flex-wrap gap-2">
            {(Object.keys(KINDS) as CalendarKind[]).map((kind) => {
              const on = !hidden.includes(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setHidden((current) => (on ? [...current, kind] : current.filter((item) => item !== kind)))
                  }
                  className={`cpd-focus inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 shadow-[inset_0_0_0_1px_var(--cpd-border)] ${on ? "" : "opacity-50"}`}
                >
                  <span className="grid h-3.5 w-3.5 place-items-center rounded-full text-white" style={{ background: KINDS[kind].color }}>
                    {on ? <Check aria-hidden="true" className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="text-xs">{KINDS[kind].label}</span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card label="Selected day">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selected}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.3, ease: E_OUT }}
            >
              <p className="text-[13px] font-semibold text-[var(--cpd-text)]">
                {formatKey(selected, { weekday: "long" })}
                {selected === today ? " · Today" : ""}
              </p>
              <h2 className="mt-0.5 text-[26px] font-semibold tracking-[-0.035em]">
                {formatKey(selected, { day: "numeric", month: "long" })}
              </h2>
              {agenda.length ? (
                <ol className="mt-4 grid gap-2">
                  {agenda.map((event) => (
                    <li key={event.id}>
                      <Link
                        href={eventHref(role, event)}
                        className="cpd-focus block rounded-[13px] bg-[#fbf5f1] py-3 pr-3 pl-4 transition-colors hover:bg-[var(--cpd-soft)]"
                        style={{ boxShadow: `inset 4px 0 0 ${event.late ? "#a83232" : KINDS[event.kind].color}` }}
                      >
                        <span className="block text-sm leading-snug font-semibold">{event.title}</span>
                        <span className="mt-0.5 block text-xs text-[var(--cpd-muted)]">{event.detail}</span>
                        <span className="mt-1 block text-[11.5px] font-semibold" style={{ color: event.late ? "#a83232" : KINDS[event.kind].color }}>
                          {event.late ? "Overdue" : KINDS[event.kind].label}
                          {event.done && event.kind !== "PAYMENT" ? " · Done" : ""}
                          {event.at ? ` · ${timeFormat.format(new Date(event.at))}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 text-[13px] text-[var(--cpd-muted)]">Nothing scheduled.</p>
              )}
            </motion.div>
          </AnimatePresence>
        </Card>

        <Card label="Coming up">
          <CardHead title="Coming up" />
          {upcoming.length ? (
            <ol className="mt-3 grid gap-1">
              {upcoming.map((event) => {
                const days = daysBetween(today, event.date);
                return (
                  <li key={event.id}>
                    <button
                      type="button"
                      onClick={() => goTo(event.date)}
                      className="cpd-focus -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#fbf5f1]"
                    >
                      <span className="grid h-11 w-11 flex-none place-items-center content-center rounded-xl bg-[var(--cpd-soft)] leading-none text-[var(--cpd-text)]">
                        <b className="text-base">{Number(event.date.slice(8))}</b>
                        <span className="mt-0.5 text-[10.5px] font-semibold">{formatKey(event.date, { month: "short" })}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{event.title}</span>
                        <span className="block truncate text-xs text-[var(--cpd-muted)]">
                          {days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`} · {KINDS[event.kind].label}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-3 text-[13px] text-[var(--cpd-muted)]">Nothing in the next 60 days.</p>
          )}
        </Card>
      </div>
    </DashboardSurface>
  );
}
