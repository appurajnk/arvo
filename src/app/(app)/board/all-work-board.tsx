"use client";

import { useMemo, useState } from "react";
import { KanbanBoard, type BoardColumn } from "@/components/task/board";
import { STATUS } from "@/lib/help";
import type { TaskView } from "@/lib/task-service";

const COLUMNS: BoardColumn[] = (["TODO", "IN_PROGRESS", "DONE"] as const).map((c) => ({ id: c, title: STATUS[c]!.label, category: c }));

function uniq(tasks: TaskView[], id: (t: TaskView) => string | null, name: (t: TaskView) => string | null): [string, string][] {
  const m = new Map<string, string>();
  for (const t of tasks) {
    const k = id(t);
    if (k) m.set(k, name(t) ?? "");
  }
  return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
}

/** The agency-wide board: three status-group columns, filterable by brand, campaign, project and person. */
export function AllWorkBoard({ tasks }: { tasks: TaskView[] }) {
  const [brand, setBrand] = useState("");
  const [campaign, setCampaign] = useState("");
  const [project, setProject] = useState("");
  const [person, setPerson] = useState("");

  const brands = useMemo(() => uniq(tasks, (t) => t.clientId, (t) => t.clientName), [tasks]);
  const campaigns = useMemo(() => uniq(tasks, (t) => t.epicId, (t) => t.epicTitle), [tasks]);
  const projects = useMemo(() => uniq(tasks, (t) => t.projectId, (t) => t.projectName), [tasks]);
  const people = useMemo(() => uniq(tasks, (t) => t.assigneeId, (t) => t.assigneeName), [tasks]);

  const shown = tasks.filter(
    (t) =>
      (!brand || t.clientId === brand) &&
      (!campaign || t.epicId === campaign) &&
      (!project || (project === "none" ? !t.projectId : t.projectId === project)) &&
      (!person || (person === "none" ? !t.assigneeId : t.assigneeId === person)),
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Filter label="Brand" value={brand} onChange={setBrand} options={brands} />
        <Filter label="Campaign" value={campaign} onChange={setCampaign} options={campaigns} />
        <Filter label="Project" value={project} onChange={setProject} options={[...projects, ["none", "Standalone (no project)"]]} />
        <Filter label="Person" value={person} onChange={setPerson} options={[...people, ["none", "Unassigned"]]} />
        <span className="ml-auto text-[12px] tabular-nums text-faint">
          {shown.length} of {tasks.length} tasks
        </span>
      </div>
      <KanbanBoard columns={COLUMNS} tasks={shown} mode="category" emptyHint="No tasks here." />
    </div>
  );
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
