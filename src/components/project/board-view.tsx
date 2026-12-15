"use client";

import { useMemo, useState } from "react";
import { KanbanBoard, type BoardColumn } from "@/components/task/board";
import type { TaskView } from "@/lib/task-service";

/** Project board with simple filters by assignee and by campaign / epic. */
export function BoardView({ columns, tasks, emptyHint }: { columns: BoardColumn[]; tasks: TaskView[]; emptyHint?: string }) {
  const [assignee, setAssignee] = useState("");
  const [epic, setEpic] = useState("");

  const people = useMemo(
    () => [...new Map(tasks.filter((t) => t.assigneeId).map((t) => [t.assigneeId!, t.assigneeName ?? "Unknown"])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [tasks],
  );
  const epics = useMemo(
    () => [...new Map(tasks.filter((t) => t.epicId).map((t) => [t.epicId!, t.epicTitle ?? "Untitled"])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [tasks],
  );

  const shown = useMemo(
    () =>
      tasks.filter(
        (t) => (!assignee || (assignee === "none" ? !t.assigneeId : t.assigneeId === assignee)) && (!epic || (epic === "none" ? !t.epicId : t.epicId === epic)),
      ),
    [tasks, assignee, epic],
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label>
          <span className="sr-only">Filter by assignee</span>
          <select className="field !w-auto !py-2 text-[13px]" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Assignee: all</option>
            {people.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            <option value="none">Unassigned</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by campaign or epic</span>
          <select className="field !w-auto !py-2 text-[13px]" value={epic} onChange={(e) => setEpic(e.target.value)}>
            <option value="">Campaign / epic: all</option>
            {epics.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
            <option value="none">No campaign or epic</option>
          </select>
        </label>
        <span className="ml-auto text-[12px] tabular-nums text-faint">
          {shown.length} of {tasks.length} tasks
        </span>
      </div>
      <KanbanBoard columns={columns} tasks={shown} mode="status" emptyHint={emptyHint} />
    </div>
  );
}
