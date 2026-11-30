"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowUpRight, BadgeCheck, Search, UserPlus, Users } from "lucide-react";
import {
  Card,
  DashboardError,
  DashboardSkeleton,
  DashboardSurface,
  E_OUT,
  Empty,
  Modal,
  PersonAvatar,
  Segments,
  cardV,
  formatDay,
  formatRand,
  formatStat,
  type DashboardAction,
} from "@/components/ui/dashboard-kit";
import type { DashboardRole } from "@/lib/dashboard-data";
import { contractHref, type Person, type PersonGroup } from "@/lib/workspace";
import { useWorkspaceApi } from "@/lib/workspace-api";

const COPY: Record<DashboardRole, { title: string; subtitle: string; empty: string; action?: DashboardAction }> = {
  client: {
    title: "My team",
    subtitle: "The pros and companies working for you, and what they're carrying.",
    empty: "Once you book a pro, they show up here.",
    action: { label: "Find a pro", href: "/talent", icon: Search, primary: true },
  },
  pro: {
    title: "My clients",
    subtitle: "Everyone you work for, and what's open with them.",
    empty: "Clients show up here once a booking is paid.",
  },
  agency: {
    title: "Team & clients",
    subtitle: "Who's carrying what, and who you're working for.",
    empty: "Nobody here yet.",
    action: { label: "Manage team", href: "/team", icon: UserPlus, primary: true },
  },
  admin: {
    title: "People",
    subtitle: "The busiest pros, companies and clients on CoverPro.",
    empty: "People show up here once contracts start.",
    action: { label: "All accounts", href: "/accounts", icon: Users, primary: true },
  },
};

const profileHref = (role: DashboardRole, person: Person) => {
  if (role !== "client" || !person.profileId) return null;
  return person.group === "Companies" ? `/agency/${person.profileId}` : `/talent/${person.profileId}`;
};

/** Open work compared with the busiest person in the same group. */
const openWork = (person: Person) =>
  person.group === "Team" ? person.openTasks : person.openMilestones;

export function PeopleView({ role }: { role: DashboardRole }) {
  const { request, ready } = useWorkspaceApi();
  const [group, setGroup] = useState<PersonGroup | "All">("All");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Person | null>(null);
  const { data, error, refetch } = useQuery({
    queryKey: ["workspace-people", role],
    enabled: ready,
    queryFn: () => request<Person[]>("/workspace/people"),
  });

  if (!data) {
    return error ? (
      <DashboardError message={error.message} onRetry={() => void refetch()} />
    ) : (
      <DashboardSkeleton />
    );
  }

  const copy = COPY[role];
  const groups = [...new Set(data.map((person) => person.group))];
  const words = search.trim().toLowerCase();
  const shown = data.filter(
    (person) =>
      (group === "All" || person.group === group) &&
      (!words || `${person.name} ${person.role}`.toLowerCase().includes(words)),
  );
  const busiest = (kind: PersonGroup) =>
    Math.max(...data.filter((person) => person.group === kind).map(openWork), 1);

  return (
    <DashboardSurface title={copy.title} subtitle={copy.subtitle} actions={copy.action ? [copy.action] : []}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {groups.length > 1 ? (
          <Segments<PersonGroup | "All">
            label="Filter people"
            value={group}
            onChange={setGroup}
            options={[
              { id: "All", label: "Everyone" },
              ...groups.map((id) => ({ id, label: id })),
            ]}
          />
        ) : (
          <p className="text-sm text-[var(--cpd-muted)]">
            {data.length} {data.length === 1 ? "person" : "people"}
          </p>
        )}
        <label className="flex h-11 w-full items-center gap-2 rounded-full bg-white px-4 shadow-[var(--cpd-shadow)] focus-within:outline-2 focus-within:outline-[var(--cpd-accent)] sm:w-60">
          <Search aria-hidden="true" className="h-4 w-4 text-[var(--cpd-muted)]" />
          <span className="sr-only">Search people</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search people"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      {shown.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {shown.map((person) => {
            const work = openWork(person);
            const isTeam = person.group === "Team";
            return (
              <motion.li key={`${person.group}-${person.id}`} variants={cardV}>
                <button
                  type="button"
                  onClick={() => setOpen(person)}
                  className="cpd-focus flex h-full w-full cursor-pointer flex-col rounded-[20px] bg-white p-5 text-left shadow-[var(--cpd-shadow)] transition-transform duration-300 hover:-translate-y-1"
                >
                  <span className="flex w-full items-center gap-3">
                    <PersonAvatar name={person.name} src={person.avatarUrl} size={46} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 text-[15px] font-semibold">
                        <span className="truncate">{person.name}</span>
                        {person.verified ? (
                          <BadgeCheck aria-label="Verified" className="h-4 w-4 flex-none text-[var(--cpd-accent)]" />
                        ) : null}
                      </span>
                      <span className="block truncate text-xs text-[var(--cpd-muted)]">{person.role}</span>
                    </span>
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4 flex-none text-[var(--cpd-muted)]" />
                  </span>
                  <span className="mt-4 flex w-full justify-between text-xs">
                    <span className="text-[var(--cpd-muted)]">{isTeam ? "Open tasks" : "Open milestones"}</span>
                    <b className="font-semibold">{work}</b>
                  </span>
                  <span aria-hidden="true" className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-[var(--cpd-track)]">
                    <motion.span
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: work / busiest(person.group) }}
                      transition={{ duration: 0.8, ease: E_OUT, delay: 0.3 }}
                      className="block h-full origin-left rounded-full bg-[var(--cpd-accent)]"
                    />
                  </span>
                  <span className="mt-4 grid w-full grid-cols-3 gap-2 text-xs text-[var(--cpd-muted)]">
                    {(isTeam
                      ? [["Open", person.openTasks], ["Done", person.doneTasks], ["Total", person.openTasks + person.doneTasks]]
                      : [["Active", person.active], ["Completed", person.completed], ["In escrow", formatStat(person.held, "money")]]
                    ).map(([label, value]) => (
                      <span key={label}>
                        <b className="block text-sm font-semibold text-[var(--cpd-fg)]">{value}</b>
                        {label}
                      </span>
                    ))}
                  </span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      ) : (
        <Card label="No people">
          <Empty icon={Users}>{words ? "Nobody matches your search." : copy.empty}</Empty>
        </Card>
      )}
      {open ? (
        <Modal side title={open.name} onClose={() => setOpen(null)}>
          <div className="flex items-center gap-3">
            <PersonAvatar name={open.name} src={open.avatarUrl} size={56} />
            <div>
              <p className="text-sm">{open.role}</p>
              {open.verified ? <p className="text-xs text-[var(--cpd-text)]">Verified</p> : null}
            </div>
          </div>
          {open.group === "Team" ? (
            <>
              <h3 className="mt-6 text-sm font-semibold">Open tasks</h3>
              {open.tasks.length ? (
                <ul className="mt-2 grid gap-2">
                  {open.tasks.map((task) => (
                    <li key={task.id} className="rounded-xl bg-[#fbf5f1] px-3 py-2.5 text-sm">
                      {task.title}
                      {task.dueDate ? (
                        <span className="block text-xs text-[var(--cpd-muted)]">Due {formatDay(task.dueDate)}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-[var(--cpd-muted)]">
                  Nothing assigned. Assign tasks from the board.
                </p>
              )}
              <Link href="/board" className="mt-4 inline-block text-[var(--cpd-text)] hover:underline">
                <span className="text-sm font-semibold">Open board</span>
              </Link>
            </>
          ) : (
            <>
              <dl className="mt-6 grid grid-cols-2 gap-3">
                {[
                  ["Active projects", String(open.active)],
                  ["Completed", String(open.completed)],
                  [role === "client" ? "Paid to date" : role === "admin" ? "Released" : "Earned from them", formatRand(open.released)],
                  ["In escrow", formatRand(open.held)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-[#fbf5f1] p-3">
                    <dt className="text-xs text-[var(--cpd-muted)]">{label}</dt>
                    <dd className="mt-1 text-lg font-semibold tracking-[-0.03em]">{value}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-6 text-sm font-semibold">Latest projects</h3>
              <ul className="mt-2 grid gap-2">
                {open.projects.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={contractHref(role, project.id)}
                      className="cpd-focus flex items-center justify-between gap-3 rounded-xl bg-[#fbf5f1] px-3 py-2.5 hover:bg-[var(--cpd-soft)]"
                    >
                      <span className="truncate text-sm">{project.title}</span>
                      <span className="text-xs text-[var(--cpd-muted)] capitalize">
                        {project.status === "ACTIVE" ? "In progress" : project.status.toLowerCase()}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {profileHref(role, open) ? (
                <Link href={profileHref(role, open)!} className="mt-5 inline-block text-[var(--cpd-text)] hover:underline">
                  <span className="text-sm font-semibold">View profile</span>
                </Link>
              ) : null}
            </>
          )}
        </Modal>
      ) : null}
    </DashboardSurface>
  );
}
