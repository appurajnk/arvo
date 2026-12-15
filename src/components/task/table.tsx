"use client";

import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { TaskView } from "@/lib/task-service";
import { APPROVAL, PRIORITY, STATUS, TASK_TYPE, type HelpKey, type Legend } from "@/lib/help";
import { fmtDate } from "@/lib/format";
import { Avatar, EmptyState, TableWrap, Th } from "@/components/ui/core";
import { ApprovalBadge, OverdueBadge, PriorityBadge, StatusBadge, TypeIcon } from "@/components/ui/badges";
import { useApp } from "./provider";
import { overdue } from "./card";

type ColumnKey = "task" | "brand" | "project" | "assignee" | "due" | "priority" | "status" | "approval" | "sprint" | "points";

const COLUMNS: Record<ColumnKey, { label: string; help: HelpKey; legends?: { title: string; items: Legend }[] }> = {
  task: { label: "Task", help: "taskType", legends: [{ title: "Task types", items: TASK_TYPE }] },
  brand: { label: "Brand / Campaign", help: "taskCampaign" },
  project: { label: "Project", help: "taskProject" },
  assignee: { label: "Assignee", help: "taskAssignee" },
  due: { label: "Due", help: "taskDue" },
  priority: { label: "Priority", help: "taskPriority", legends: [{ title: "Priorities", items: PRIORITY }] },
  status: { label: "Status", help: "taskStatus", legends: [{ title: "Status groups", items: STATUS }] },
  approval: { label: "Approval", help: "taskApproval", legends: [{ title: "Approval states", items: APPROVAL }] },
  sprint: { label: "Sprint", help: "taskSprint" },
  points: { label: "Points", help: "storyPoints" },
};

const PRIORITY_ORDER = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const STATUS_ORDER = ["TODO", "IN_PROGRESS", "DONE"];

function sortValue(t: TaskView, key: ColumnKey): string | number {
  switch (key) {
    case "task": return t.title.toLowerCase();
    case "brand": return `${t.clientName ?? ""} ${t.epicTitle ?? ""}`.toLowerCase();
    case "project": return (t.projectName ?? "").toLowerCase();
    case "assignee": return (t.assigneeName ?? "~").toLowerCase();
    case "due": return t.dueDate ?? "9999";
    case "priority": return PRIORITY_ORDER.indexOf(t.priority);
    case "status": return STATUS_ORDER.indexOf(t.statusCategory);
    case "approval": return t.approvalStatus;
    case "sprint": return (t.sprintName ?? "~").toLowerCase();
    case "points": return t.storyPoints ?? -1;
  }
}

type Props = {
  tasks: TaskView[];
  columns?: ColumnKey[];
  /** Hide the filter bar for short embedded lists. */
  bare?: boolean;
  emptyTitle?: string;
  emptyText?: string;
};

/** Sortable, filterable task table. Click a row to open the task. */
export function TaskTable({ tasks, columns = ["task", "brand", "project", "assignee", "due", "priority", "status", "approval"], bare, emptyTitle, emptyText }: Props) {
  const { openTask, timezone } = useApp();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [assignee, setAssignee] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState<{ key: ColumnKey; dir: 1 | -1 } | null>(null);

  const people = useMemo(() => [...new Map(tasks.filter((t) => t.assigneeId).map((t) => [t.assigneeId!, t.assigneeName!])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [tasks]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = tasks.filter(
      (t) =>
        (!status || (status === "OVERDUE" ? overdue(t, timezone) : t.statusCategory === status)) &&
        (!priority || t.priority === priority) &&
        (!assignee || (assignee === "none" ? !t.assigneeId : t.assigneeId === assignee)) &&
        (!type || t.type === type) &&
        (!needle || `${t.key} ${t.title} ${t.clientName ?? ""} ${t.epicTitle ?? ""} ${t.assigneeName ?? ""} ${t.projectName ?? ""} ${t.channelName ?? ""}`.toLowerCase().includes(needle)),
    );
    if (sort) {
      list = [...list].sort((a, b) => {
        const x = sortValue(a, sort.key);
        const y = sortValue(b, sort.key);
        return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
      });
    }
    return list;
  }, [tasks, q, status, priority, assignee, type, sort, timezone]);

  const toggle = (key: ColumnKey) => setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }));

  if (!tasks.length) {
    return <EmptyState title={emptyTitle ?? "No tasks yet"}>{emptyText ?? "Tasks appear here once they are created or assigned."}</EmptyState>;
  }

  return (
    <div>
      {!bare && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <span className="sr-only">Search tasks</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
            <input className="field !pl-9" placeholder="Search tasks, brands, people…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <Filter label="Status" value={status} onChange={setStatus} options={[...Object.entries(STATUS).map(([k, v]) => [k, v.label] as [string, string]), ["OVERDUE", "Overdue"]]} />
          <Filter label="Priority" value={priority} onChange={setPriority} options={Object.entries(PRIORITY).map(([k, v]) => [k, v.label])} />
          <Filter label="Assignee" value={assignee} onChange={setAssignee} options={[...people, ["none", "Unassigned"]]} />
          <Filter label="Type" value={type} onChange={setType} options={Object.entries(TASK_TYPE).map(([k, v]) => [k, v.label])} />
          <span className="ml-auto text-[12px] tabular-nums text-faint">
            {rows.length} of {tasks.length}
          </span>
        </div>
      )}
      <TableWrap>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr>
              {columns.map((c) => (
                <Th key={c} help={COLUMNS[c].help} legends={COLUMNS[c].legends}>
                  <button type="button" onClick={() => toggle(c)} className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-ink" title="Sort by this column">
                    {COLUMNS[c].label}
                    {sort?.key === c && (sort.dir === 1 ? <ArrowUp size={11} aria-label="ascending" /> : <ArrowDown size={11} aria-label="descending" />)}
                  </button>
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} onClick={() => openTask(t.id)} className="cursor-pointer hover:bg-bg [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl [&>td]:px-3 [&>td]:py-2.5">
                {columns.map((c) => (
                  <td key={c} className="align-middle">
                    {cell(t, c, overdue(t, timezone), openTask)}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-faint">
                  No tasks match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}

function cell(t: TaskView, c: ColumnKey, late: boolean, open: (id: string) => void) {
  switch (c) {
    case "task":
      return (
        <div className="flex min-w-[220px] items-center gap-2.5">
          <TypeIcon type={t.type} />
          <div className="min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                open(t.id);
              }}
              className="block max-w-[380px] truncate text-left font-semibold hover:underline"
            >
              {t.title}
            </button>
            <span className="text-[11.5px] text-faint">{[t.key, t.channelName].filter(Boolean).join(" · ")}</span>
          </div>
        </div>
      );
    case "brand":
      return (
        <div className="min-w-[120px]">
          <div>{t.clientName ?? <span className="text-faint">-</span>}</div>
          {t.epicTitle && <div className="max-w-[200px] truncate text-[11.5px] text-faint">{t.epicTitle}</div>}
        </div>
      );
    case "project":
      return t.projectName ? <span className="whitespace-nowrap">{t.projectName}</span> : <span className="text-faint" title="A quick assignment that is not in a project">Standalone</span>;
    case "assignee":
      return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <Avatar name={t.assigneeName} />
          {t.assigneeName ?? <span className="text-faint">Unassigned</span>}
        </span>
      );
    case "due":
      return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap tabular-nums">
          {t.dueDate ? fmtDate(t.dueDate, "UTC") : <span className="text-faint">-</span>}
          {late && <OverdueBadge />}
        </span>
      );
    case "priority":
      return <PriorityBadge value={t.priority} />;
    case "status":
      return <StatusBadge category={t.statusCategory} name={t.statusName} />;
    case "approval":
      return <ApprovalBadge value={t.approvalStatus} />;
    case "sprint":
      return t.sprintName ? <span className="whitespace-nowrap">{t.sprintName}</span> : <span className="text-faint">Backlog</span>;
    case "points":
      return <span className="tabular-nums">{t.storyPoints ?? <span className="text-faint">-</span>}</span>;
  }
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label>
      <span className="sr-only">Filter by {label.toLowerCase()}</span>
      <select className="field !w-auto !py-2 text-[13px]" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{label}: all</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
