"use client";

import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { Clock, Ellipsis, Flag, FolderOpen, Lock, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  DashboardError,
  DashboardSkeleton,
  DashboardSurface,
  E_OUT,
  Modal,
  PersonAvatar,
  PillButton,
  Segments,
  cardV,
  formatDay,
  formatRand,
} from "@/components/ui/dashboard-kit";
import type { DashboardRole } from "@/lib/dashboard-data";
import {
  contractHref,
  daysBetween,
  todayKey,
  type BoardData,
  type BoardMilestone,
  type BoardTask,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/workspace";
import { useWorkspaceApi } from "@/lib/workspace-api";

const COLUMNS: { id: TaskStatus; label: string; dot: string }[] = [
  { id: "TODO", label: "To do", dot: "#b9a79b" },
  { id: "IN_PROGRESS", label: "In progress", dot: "#dd5c1b" },
  { id: "REVIEW", label: "In review", dot: "#f0a67c" },
  { id: "DONE", label: "Done", dot: "#8a3610" },
];

const PRIORITY: Record<TaskPriority, { label: string; tone: string }> = {
  HIGH: { label: "High", tone: "text-[#a83232]" },
  MEDIUM: { label: "Medium", tone: "text-[var(--cpd-text)]" },
  LOW: { label: "Low", tone: "text-[var(--cpd-muted)]" },
};

type Filter = "all" | "tasks" | "milestones" | "high" | "week";

/** Moves a task to a column, before another task or at the end. */
const moveTask = (list: BoardTask[], id: string, status: TaskStatus, beforeId: string | null) => {
  const task = list.find((item) => item.id === id);
  if (!task) return list;
  const rest = list.filter((item) => item.id !== id);
  const at = beforeId ? rest.findIndex((item) => item.id === beforeId) : -1;
  const moved = { ...task, status };
  return at < 0 ? [...rest, moved] : [...rest.slice(0, at), moved, ...rest.slice(at)];
};

const nextInColumn = (list: BoardTask[], id: string) => {
  const index = list.findIndex((item) => item.id === id);
  const status = list[index]?.status;
  return list.slice(index + 1).find((item) => item.status === status)?.id ?? null;
};

function DueLabel({ date, done }: { date: string; done: boolean }) {
  const days = daysBetween(todayKey(), date);
  const late = !done && days < 0;
  const text = done
    ? formatDay(date)
    : days < 0
      ? `${-days}d late`
      : days === 0
        ? "Today"
        : days === 1
          ? "Tomorrow"
          : days < 15
            ? `In ${days} days`
            : formatDay(date);
  return (
    <span className={`inline-flex items-center gap-1 ${late ? "font-semibold text-[#a83232]" : ""}`}>
      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
      <span className="sr-only">Due </span>
      {text}
    </span>
  );
}

function TaskBody({ task, data }: { task: BoardTask; data: BoardData }) {
  const priority = PRIORITY[task.priority];
  const assignee = data.people.find((person) => person.id === task.assigneeId);
  const project = data.projects.find((item) => item.id === task.contractId);
  const done = task.status === "DONE";
  return (
    <>
      <div className="flex min-h-7 items-center gap-2 pr-8">
        {task.tag ? (
          <span className="max-w-[55%] truncate rounded-full bg-[var(--cpd-soft)] px-2.5 py-[3px] text-[11px] font-semibold text-[var(--cpd-text)]">
            {task.tag}
          </span>
        ) : null}
        <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${priority.tone}`}>
          <Flag aria-hidden="true" className="h-3 w-3" />
          {priority.label}
        </span>
      </div>
      <p className={`mt-1.5 text-sm leading-snug font-semibold break-words ${done ? "text-[var(--cpd-muted)] line-through" : ""}`}>
        {task.title}
      </p>
      {task.notes ? (
        <p className="mt-1 line-clamp-2 text-xs break-words text-[var(--cpd-muted)]">{task.notes}</p>
      ) : null}
      {task.dueDate || project || assignee ? (
        <div className="mt-2.5 flex items-center gap-2.5 text-[11.5px] text-[var(--cpd-muted)]">
          {task.dueDate ? <DueLabel date={task.dueDate} done={done} /> : null}
          {project ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <FolderOpen aria-hidden="true" className="h-3.5 w-3.5 flex-none" />
              <span className="truncate">{project.title}</span>
            </span>
          ) : null}
          {assignee ? (
            <span className="ml-auto flex-none" title={assignee.name}>
              <PersonAvatar name={assignee.name} src={assignee.avatarUrl} size={26} />
              <span className="sr-only">Assigned to {assignee.name}</span>
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function MilestoneCard({ milestone, role }: { milestone: BoardMilestone; role: DashboardRole }) {
  const review = milestone.status === "REVIEW";
  return (
    <Link
      href={contractHref(role, milestone.contractId)}
      className="cpd-focus block rounded-2xl border border-dashed border-[#e3c9b9] bg-[#fffaf7] p-3.5 transition-colors hover:border-[var(--cpd-accent)]"
    >
      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cpd-text)]">
        <Lock aria-hidden="true" className="h-3 w-3" />
        {review ? (role === "client" ? "Review this work" : "Awaiting approval") : "Milestone"}
        <strong className="ml-auto text-xs text-[var(--cpd-fg)]">{formatRand(milestone.amount)}</strong>
      </span>
      <span className="mt-1.5 block text-sm leading-snug font-semibold break-words">{milestone.title}</span>
      <span className="mt-2 flex items-center gap-2.5 text-[11.5px] text-[var(--cpd-muted)]">
        <DueLabel date={milestone.dueDate} done={milestone.status === "DONE" || review} />
        <span className="truncate">{milestone.contractTitle}</span>
      </span>
    </Link>
  );
}

function TaskMenu({
  task,
  onClose,
  onMove,
  onEdit,
  onDelete,
}: {
  task: BoardTask;
  onClose: () => void;
  onMove: (status: TaskStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const away = (event: globalThis.PointerEvent) => {
      const target = event.target as HTMLElement;
      if (!ref.current?.contains(target) && !target.closest("[data-task-menu]")) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  const item =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[13px] outline-none hover:bg-[var(--cpd-soft)] focus-visible:bg-[var(--cpd-soft)]";
  return (
    <motion.div
      ref={ref}
      role="group"
      aria-label={`Actions for ${task.title}`}
      initial={{ opacity: 0, scale: 0.94, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2, ease: E_OUT }}
      className="absolute top-11 right-2 z-30 min-w-[180px] origin-top-right rounded-[14px] bg-white p-1.5 shadow-[0_0_0_1px_var(--cpd-border),0_24px_60px_-20px_rgb(60_30_15/.4)]"
    >
      <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold text-[var(--cpd-muted)]">Move to</p>
      {COLUMNS.filter((column) => column.id !== task.status).map((column) => (
        <button key={column.id} type="button" className={item} onClick={() => onMove(column.id)}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: column.dot }} />
          {column.label}
        </button>
      ))}
      <div className="my-1 h-px bg-[var(--cpd-border)]" />
      <button type="button" className={item} onClick={onEdit}>
        <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> Edit
      </button>
      <button type="button" className={`${item} text-[#a83232]`} onClick={onDelete}>
        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" /> Delete
      </button>
    </motion.div>
  );
}

type TaskDraft = {
  title: string;
  notes: string;
  tag: string;
  priority: TaskPriority;
  dueDate: string;
  contractId: string;
  assigneeId: string;
};

function TaskDialog({
  task,
  data,
  onSave,
  onClose,
}: {
  task: BoardTask | null;
  data: BoardData;
  onSave: (draft: TaskDraft) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<TaskDraft>({
    title: task?.title ?? "",
    notes: task?.notes ?? "",
    tag: task?.tag ?? "",
    priority: task?.priority ?? "MEDIUM",
    dueDate: task?.dueDate ?? "",
    contractId: data.projects.some((item) => item.id === task?.contractId) ? (task?.contractId ?? "") : "",
    assigneeId: data.people.some((item) => item.id === task?.assigneeId) ? (task?.assigneeId ?? "") : "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (field: keyof TaskDraft) => (event: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(draft);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The task could not be saved.");
      setSaving(false);
    }
  };
  const field =
    "h-11 w-full rounded-xl border-[1.5px] border-[var(--cpd-border)] bg-[#fdf9f7] px-3 text-sm text-[var(--cpd-fg)] outline-none focus-visible:border-[var(--cpd-accent)]";
  const label = "grid min-w-0 gap-1.5 text-[13px] font-medium text-[var(--cpd-muted)]";
  return (
    <Modal title={task ? "Edit task" : "New task"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <label className={label}>
          Title
          <input required maxLength={120} value={draft.title} onChange={set("title")} className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Priority
            <select value={draft.priority} onChange={set("priority")} className={field}>
              {Object.entries(PRIORITY).map(([id, item]) => (
                <option key={id} value={id}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Due date
            <input type="date" value={draft.dueDate} onChange={set("dueDate")} className={field} />
          </label>
        </div>
        <label className={label}>
          Label
          <input maxLength={24} value={draft.tag} onChange={set("tag")} placeholder="e.g. Materials" className={field} />
        </label>
        {data.projects.length ? (
          <label className={label}>
            Project
            <select value={draft.contractId} onChange={set("contractId")} className={field}>
              <option value="">None</option>
              {data.projects.map((item) => (
                <option key={item.id} value={item.id}>{item.title}</option>
              ))}
            </select>
          </label>
        ) : null}
        {data.people.length ? (
          <label className={label}>
            Assigned to
            <select value={draft.assigneeId} onChange={set("assigneeId")} className={field}>
              <option value="">Nobody</option>
              {data.people.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className={label}>
          Notes
          <textarea maxLength={1000} rows={3} value={draft.notes} onChange={set("notes")} className={`${field} h-auto py-2.5`} />
        </label>
        {error ? <p role="alert" className="text-[13px] text-[#a83232]">{error}</p> : null}
        <div className="flex justify-end gap-2.5">
          <PillButton onClick={onClose}>Cancel</PillButton>
          <PillButton primary type="submit" disabled={saving}>
            {saving ? "Saving…" : task ? "Save" : "Add task"}
          </PillButton>
        </div>
      </form>
    </Modal>
  );
}

export function KanbanBoard({ role }: { role: DashboardRole }) {
  const { request, ready } = useWorkspaceApi();
  const queryClient = useQueryClient();
  const queryKey = ["workspace-board", role];
  const { data, error, refetch } = useQuery({
    queryKey,
    enabled: ready,
    queryFn: () => request<BoardData>("/workspace/board"),
  });

  if (!data) {
    return error ? (
      <DashboardError message={error.message} onRetry={() => void refetch()} />
    ) : (
      <DashboardSkeleton />
    );
  }
  return (
    <BoardView
      data={data}
      role={role}
      setTasks={(update) =>
        queryClient.setQueryData<BoardData>(queryKey, (current) =>
          current ? { ...current, tasks: update(current.tasks) } : current,
        )
      }
      onStale={() => {
        // Task dates also show on the calendar and in team workloads.
        void queryClient.invalidateQueries({ queryKey: ["workspace-calendar"] });
        void queryClient.invalidateQueries({ queryKey: ["workspace-people"] });
      }}
      reload={() => void refetch()}
      request={request}
    />
  );
}

export function BoardView({
  data,
  role,
  setTasks,
  onStale,
  reload,
  request,
}: {
  data: BoardData;
  role: DashboardRole;
  setTasks: (update: (tasks: BoardTask[]) => BoardTask[]) => void;
  onStale: () => void;
  reload: () => void;
  request: <T>(path: string, init?: { method: string; body?: unknown }) => Promise<T>;
}) {
  const reduce = useReducedMotion();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ task: BoardTask | null } | null>(null);
  const [deleting, setDeleting] = useState<BoardTask | null>(null);
  const [notice, setNotice] = useState("");
  const [live, setLive] = useState("");
  // While a card is dragged, its provisional order; otherwise the saved one.
  const [order, setOrder] = useState<BoardTask[] | null>(null);
  const [drag, setDrag] = useState<{ id: string; width: number } | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const tasks = order ?? data.tasks;
  const today = todayKey();
  const words = search.trim().toLowerCase();
  const inWeek = (date: string | null, done: boolean) => {
    if (!date || done) return false;
    const days = daysBetween(today, date);
    return days >= 0 && days <= 7;
  };
  const shownTasks = tasks.filter((task) => {
    if (filter === "milestones") return false;
    if (filter === "high" && task.priority !== "HIGH") return false;
    if (filter === "week" && !inWeek(task.dueDate, task.status === "DONE")) return false;
    return !words || `${task.title} ${task.tag ?? ""} ${task.notes ?? ""}`.toLowerCase().includes(words);
  });
  const shownMilestones = data.milestones.filter((item) => {
    if (filter === "tasks" || filter === "high") return false;
    if (filter === "week" && !inWeek(item.dueDate, item.status === "DONE")) return false;
    return !words || `${item.title} ${item.contractTitle}`.toLowerCase().includes(words);
  });

  const fail = (reason: unknown) => {
    setNotice(reason instanceof Error ? reason.message : "That change could not be saved.");
    reload();
  };

  const commitMove = async (id: string, next: BoardTask[]) => {
    const before = data.tasks.find((task) => task.id === id);
    const after = next.find((task) => task.id === id);
    setOrder(null);
    if (!before || !after) return;
    const beforeId = nextInColumn(next, id);
    if (before.status === after.status && beforeId === nextInColumn(data.tasks, id)) return;
    setTasks(() => next);
    setNotice("");
    setLive(`Moved ${after.title} to ${COLUMNS.find((column) => column.id === after.status)?.label}`);
    try {
      await request(`/workspace/tasks/${id}`, {
        method: "PATCH",
        body: { status: after.status, beforeId },
      });
      onStale();
    } catch (reason) {
      fail(reason);
    }
  };

  const startDrag = (event: PointerEvent<HTMLElement>, task: BoardTask) => {
    // Touch scrolls the board; moving there goes through the card menu.
    if (event.pointerType === "touch" || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const box = event.currentTarget.getBoundingClientRect();
    const start = { x: event.clientX, y: event.clientY };
    const grab = { x: event.clientX - box.left, y: event.clientY - box.top };
    const pointerId = event.pointerId;
    let list = tasks;
    let spot = "";
    let active = false;

    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!active) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
        active = true;
        setMenu(null);
        setDrag({ id: task.id, width: box.width });
      }
      const frame = wrap.getBoundingClientRect();
      x.set(ev.clientX - frame.left - grab.x);
      y.set(ev.clientY - frame.top - grab.y);
      const column = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest<HTMLElement>("[data-board-column]");
      if (!column) return setOver(null);
      const status = column.dataset.boardColumn as TaskStatus;
      setOver(status);
      const below = [...column.querySelectorAll<HTMLElement>("[data-board-task]")].find((card) => {
        if (card.dataset.boardTask === task.id) return false;
        const rect = card.getBoundingClientRect();
        return ev.clientY < rect.top + rect.height / 2;
      });
      const beforeId = below?.dataset.boardTask ?? null;
      const key = `${status}|${beforeId ?? ""}`;
      if (key === spot) return;
      spot = key;
      list = moveTask(list, task.id, status, beforeId);
      setOrder(list);
    };
    const stop = async (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      if (!active) return;
      setOver(null);
      if (ev.type === "pointercancel") {
        setDrag(null);
        setOrder(null);
        return;
      }
      const slot = wrap.querySelector(`[data-board-task="${task.id}"]`)?.getBoundingClientRect();
      if (slot && !reduce) {
        const frame = wrap.getBoundingClientRect();
        await Promise.all([
          animate(x, slot.left - frame.left, { duration: 0.25, ease: E_OUT }),
          animate(y, slot.top - frame.top, { duration: 0.25, ease: E_OUT }),
        ]);
      }
      setDrag(null);
      void commitMove(task.id, list);
    };
    event.preventDefault();
    x.set(box.left - wrap.getBoundingClientRect().left);
    y.set(box.top - wrap.getBoundingClientRect().top);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const save = async (draft: TaskDraft) => {
    const task = dialog?.task ?? null;
    const body: Partial<TaskDraft> = { ...draft };
    // A finished project (or someone who left) isn't offered in the form: keep the link.
    if (!draft.contractId && task?.contractId && !data.projects.some((item) => item.id === task.contractId)) {
      delete body.contractId;
    }
    if (!draft.assigneeId && task?.assigneeId && !data.people.some((item) => item.id === task.assigneeId)) {
      delete body.assigneeId;
    }
    const saved = await request<BoardTask>(
      task ? `/workspace/tasks/${task.id}` : "/workspace/tasks",
      { method: task ? "PATCH" : "POST", body },
    );
    setTasks((current) =>
      task ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved],
    );
    onStale();
    setDialog(null);
  };

  const remove = async (task: BoardTask) => {
    setDeleting(null);
    setTasks((current) => current.filter((item) => item.id !== task.id));
    try {
      await request(`/workspace/tasks/${task.id}`, { method: "DELETE" });
      onStale();
    } catch (reason) {
      fail(reason);
    }
  };

  const ghost = drag ? tasks.find((task) => task.id === drag.id) : undefined;

  return (
    <DashboardSurface
      title={role === "agency" ? "Team board" : "Board"}
      subtitle="Drag your tasks between stages. Milestones move when work is submitted or approved."
      controls={
        <PillButton primary onClick={() => setDialog({ task: null })}>
          <Plus aria-hidden="true" className="h-[18px] w-[18px]" /> New task
        </PillButton>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segments<Filter>
          label="Filter cards"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All" },
            { id: "tasks", label: "Tasks" },
            { id: "milestones", label: "Milestones" },
            { id: "high", label: "High priority" },
            { id: "week", label: "Due this week" },
          ]}
        />
        <label className="flex h-11 w-full items-center gap-2 rounded-full bg-white px-4 shadow-[var(--cpd-shadow)] focus-within:outline-2 focus-within:outline-[var(--cpd-accent)] sm:w-60">
          <Search aria-hidden="true" className="h-4 w-4 text-[var(--cpd-muted)]" />
          <span className="sr-only">Search the board</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search cards"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      {notice ? (
        <p role="alert" className="mb-4 rounded-2xl bg-[#fdeceb] px-4 py-3 text-sm text-[#a83232]">{notice}</p>
      ) : null}
      <div ref={wrapRef} className="relative">
        <div className="relative grid snap-x snap-mandatory auto-cols-[84%] grid-flow-col items-start gap-3 overflow-x-auto pb-2 sm:auto-cols-[46%] lg:auto-cols-[minmax(0,1fr)] lg:overflow-visible">
          {COLUMNS.map((column) => {
            const own = shownTasks.filter((task) => task.status === column.id);
            const work = shownMilestones.filter((item) => item.status === column.id);
            return (
              <motion.section
                key={column.id}
                variants={cardV}
                data-board-column={column.id}
                aria-label={`${column.label}, ${own.length + work.length} cards`}
                className={`flex min-h-[420px] min-w-0 snap-start flex-col rounded-[20px] p-3 transition-[background-color,box-shadow] duration-200 ${
                  over === column.id
                    ? "bg-[var(--cpd-soft)] shadow-[inset_0_0_0_2px_#f0a67c]"
                    : "bg-white/55 shadow-[inset_0_0_0_1px_var(--cpd-border)]"
                }`}
              >
                <div className="flex items-center gap-2.5 px-1 pt-1 pb-3">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: column.dot }} />
                  <h2 className="text-[15px] font-semibold">{column.label}</h2>
                  <span className="ml-auto min-w-7 rounded-full bg-white px-2 py-0.5 text-center text-xs font-semibold shadow-[inset_0_0_0_1px_var(--cpd-border)]">
                    {own.length + work.length}
                  </span>
                </div>
                <div className="grid min-h-[60px] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-2.5">
                  {own.map((task) => {
                    const placeholder = drag?.id === task.id;
                    return (
                      <motion.article
                        key={task.id}
                        layout={drag ? "position" : false}
                        data-board-task={task.id}
                        onPointerDown={(event) => startDrag(event, task)}
                        transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                        className={`relative rounded-2xl select-none ${menu === task.id ? "z-20" : ""} ${
                          placeholder
                            ? "bg-[var(--cpd-soft)] shadow-[inset_0_0_0_1.5px_#f0a67c]"
                            : "cursor-grab bg-white shadow-[var(--cpd-shadow)] active:cursor-grabbing"
                        }`}
                      >
                        <div className={`p-3.5 ${placeholder ? "invisible" : ""}`}>
                          <TaskBody task={task} data={data} />
                          <button
                            type="button"
                            data-task-menu
                            aria-label={`Actions for ${task.title}`}
                            aria-expanded={menu === task.id}
                            onClick={() => setMenu(menu === task.id ? null : task.id)}
                            className="cpd-focus absolute top-2.5 right-2.5 grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[var(--cpd-muted)] hover:bg-[var(--cpd-track)]"
                          >
                            <Ellipsis aria-hidden="true" className="h-[18px] w-[18px]" />
                          </button>
                        </div>
                        <AnimatePresence>
                          {menu === task.id ? (
                            <TaskMenu
                              task={task}
                              onClose={() => setMenu(null)}
                              onMove={(status) => {
                                setMenu(null);
                                void commitMove(task.id, moveTask(data.tasks, task.id, status, null));
                              }}
                              onEdit={() => {
                                setMenu(null);
                                setDialog({ task });
                              }}
                              onDelete={() => {
                                setMenu(null);
                                setDeleting(task);
                              }}
                            />
                          ) : null}
                        </AnimatePresence>
                      </motion.article>
                    );
                  })}
                  {work.map((item) => (
                    <MilestoneCard key={item.id} milestone={item} role={role} />
                  ))}
                  {own.length + work.length === 0 ? (
                    <p className="rounded-[14px] px-2.5 py-5 text-center text-[13px] text-[var(--cpd-muted)] shadow-[inset_0_0_0_1.5px_var(--cpd-border)]">
                      {words || filter !== "all" ? "No matches here" : "Drop a card here"}
                    </p>
                  ) : null}
                </div>
              </motion.section>
            );
          })}
        </div>
        {drag && ghost ? (
          <motion.div
            aria-hidden="true"
            style={{ x, y, width: drag.width }}
            className="pointer-events-none absolute top-0 left-0 z-40 rotate-1 rounded-2xl bg-white p-3.5 shadow-[0_24px_50px_-16px_rgb(60_30_15/.5)]"
          >
            <TaskBody task={ghost} data={data} />
          </motion.div>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">{live}</p>
      {dialog ? (
        <TaskDialog task={dialog.task} data={data} onSave={save} onClose={() => setDialog(null)} />
      ) : null}
      {deleting ? (
        <Modal title="Delete this task?" onClose={() => setDeleting(null)}>
          <p className="text-sm text-[var(--cpd-muted)]">“{deleting.title}” will be removed for good.</p>
          <div className="mt-5 flex justify-end gap-2.5">
            <PillButton onClick={() => setDeleting(null)}>Keep it</PillButton>
            <PillButton primary onClick={() => void remove(deleting)}>Delete</PillButton>
          </div>
        </Modal>
      ) : null}
    </DashboardSurface>
  );
}
