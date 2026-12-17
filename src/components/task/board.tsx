"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { TaskView } from "@/lib/task-service";
import { STATUS } from "@/lib/help";
import { cn } from "@/lib/cn";
import { moveTaskAction } from "@/app/actions/tasks";
import { InfoTip } from "@/components/ui/info-tip";
import { TaskCard } from "./card";
import { useApp } from "./provider";

export type BoardColumn = { id: string; title: string; category: "TODO" | "IN_PROGRESS" | "DONE" };

type Props = {
  columns: BoardColumn[];
  tasks: TaskView[];
  /** "status" = columns are a project's workflow columns; "category" = the three status groups. */
  mode: "status" | "category";
  emptyHint?: string;
};

const columnOf = (t: TaskView, mode: Props["mode"]) => (mode === "status" ? t.workflowStatusId : t.statusCategory);

/** Kanban board. Drag a card to another column to change its status. */
export function KanbanBoard({ columns, tasks, mode, emptyHint }: Props) {
  const [items, setItems] = useState(tasks);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  const dndId = useId();
  const { flash } = useApp();
  useEffect(() => setItems(tasks), [tasks]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const active = items.find((t) => t.id === activeId) ?? null;

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const columnId = e.over?.id ? String(e.over.id) : null;
    const task = items.find((t) => t.id === e.active.id);
    if (!columnId || !task || columnOf(task, mode) === columnId) return;
    const column = columns.find((c) => c.id === columnId);
    if (!column) return;
    const before = items;
    setItems((list) =>
      list.map((t) => (t.id === task.id ? { ...t, statusCategory: column.category, statusName: column.title, workflowStatusId: mode === "status" ? column.id : t.workflowStatusId } : t)),
    );
    setError(null);
    start(async () => {
      const res = await moveTaskAction(task.id, mode === "status" ? { workflowStatusId: column.id } : { statusCategory: column.category });
      if (!res.ok) {
        setItems(before);
        setError(res.error);
        flash(res.error);
      }
      router.refresh();
    });
  }

  return (
    <div>
      {error && (
        <p role="alert" className="tone-rose mb-3 rounded-2xl px-4 py-2 text-[13px] font-medium">
          {error}
        </p>
      )}
      <DndContext id={dndId} sensors={sensors} onDragStart={(e) => setActiveId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="scroll-thin flex gap-3 overflow-x-auto pb-3">
          {columns.map((c) => (
            <Column key={c.id} column={c} tasks={items.filter((t) => columnOf(t, mode) === c.id)} emptyHint={emptyHint} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{active ? <TaskCard task={active} className="rotate-2 opacity-95" /> : null}</DragOverlay>
      </DndContext>
    </div>
  );
}

function Column({ column, tasks, emptyHint }: { column: BoardColumn; tasks: TaskView[]; emptyHint?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const points = tasks.reduce((n, t) => n + (t.storyPoints ?? 0), 0);
  return (
    <section ref={setNodeRef} aria-label={column.title} className={cn("flex w-[290px] shrink-0 flex-col rounded-3xl bg-surface p-2.5 transition-colors", isOver && "bg-line")}>
      <header className="flex items-center gap-2 px-2 pb-2.5 pt-1.5">
        <span className={cn("h-2 w-2 rounded-full", `dot-${STATUS[column.category]!.tone}`)} aria-hidden />
        <h3 className="text-[13px] font-semibold">{column.title}</h3>
        <span className="text-[12px] tabular-nums text-faint">{tasks.length}</span>
        <InfoTip help={`Counts as "${STATUS[column.category]!.label}". ${STATUS[column.category]!.help}`} />
        {points > 0 && (
          <span className="ml-auto text-[11.5px] tabular-nums text-faint" title="Story points in this column">
            {points} pts
          </span>
        )}
      </header>
      <div className="flex min-h-[80px] flex-col gap-2">
        {tasks.map((t) => (
          <Draggable key={t.id} task={t} />
        ))}
        {!tasks.length && <p className="px-2 py-5 text-center text-[12px] text-faint">{emptyHint ?? "Drag a card here."}</p>}
      </div>
    </section>
  );
}

function Draggable({ task }: { task: TaskView }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn("touch-none", isDragging && "opacity-30")} aria-roledescription="draggable task">
      <TaskCard task={task} />
    </div>
  );
}
