"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { completeSprintAction, createSprintAction, deleteSprintAction, startSprintAction, updateSprintAction } from "@/app/actions/projects";
import { moveTaskAction } from "@/app/actions/tasks";
import { NewWorkButton } from "@/components/shell/client";
import { useApp } from "@/components/task/provider";
import { PriorityBadge, SprintBadge, StatusBadge, TypeIcon } from "@/components/ui/badges";
import { Avatar, Badge, Button, Field, SectionTitle } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { fmtDate } from "@/lib/format";
import { SPRINT_STATE, TASK_TYPE } from "@/lib/help";
import { sumPoints } from "@/lib/sprint-math";
import type { TaskView } from "@/lib/task-service";
import { ErrorNote, useAct } from "./use-act";

const BACKLOG = "backlog";

export type BacklogSprint = { id: string; name: string; state: "PLANNED" | "ACTIVE"; goal: string; startDate: string | null; endDate: string | null };
type Lists = Record<string, string[]>;
type Target = { id: string; label: string };

function buildLists(sprints: BacklogSprint[], tasks: TaskView[]): Lists {
  const lists: Lists = {};
  for (const s of sprints) lists[s.id] = [];
  lists[BACKLOG] = [];
  for (const t of tasks) lists[t.sprintId ?? BACKLOG]?.push(t.id);
  return lists;
}

const containerOf = (lists: Lists, taskId: string) => Object.keys(lists).find((k) => lists[k]!.includes(taskId)) ?? null;

function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const pts = (n: number) => `${n} pt${n === 1 ? "" : "s"}`;

/* ---------- create sprint (page header) ---------- */

export function CreateSprintButton({ projectId }: { projectId: string }) {
  const { pending, error, act } = useAct();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="soft" disabled={pending} onClick={() => act(() => createSprintAction(projectId))}>
        <Plus size={16} aria-hidden /> {pending ? "Creating…" : "Create sprint"}
      </Button>
      {error && (
        <p role="alert" className="text-[12px] font-medium text-[var(--rose-ink)]">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------- epics & campaigns strip ---------- */

export function EpicStrip({ projectId, epics }: { projectId: string; epics: TaskView[] }) {
  const { openTask } = useApp();
  return (
    <section aria-label="Epics and campaigns" className="mb-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <SectionTitle
          className="!mb-0"
          help="Campaigns and epics group related tasks in this project. A campaign is an epic with dates, a budget and a promo type. Click one to open it."
          legends={[{ title: "Task types", items: TASK_TYPE }]}
        >
          Epics &amp; campaigns
        </SectionTitle>
        <div className="flex flex-wrap gap-2">
          <NewWorkButton label="Campaign" mode="campaign" projectId={projectId} variant="soft" size="sm" />
          <NewWorkButton label="Epic" mode="epic" projectId={projectId} variant="soft" size="sm" />
        </div>
      </div>
      {epics.length ? (
        <ul className="scroll-thin flex gap-2 overflow-x-auto pb-1">
          {epics.map((e) => (
            <li key={e.id} className="shrink-0">
              <button type="button" onClick={() => openTask(e.id)} className="press tone-lilac flex max-w-[260px] items-center gap-2 rounded-2xl px-3 py-2 text-left">
                <TypeIcon type="EPIC" size={18} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-ink">{e.title}</span>
                  <span className="block text-[11.5px] opacity-80">
                    {e.key} · {e.isCampaign ? "Campaign" : "Epic"}
                    {e.statusCategory === "DONE" ? " · Done" : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-surface px-4 py-3 text-[13px] text-muted">
          No campaigns or epics in this project yet. Create a campaign for a client promotion, or an epic for any other large piece of work, then link tasks to it.
        </p>
      )}
    </section>
  );
}

/* ---------- backlog ---------- */

type Props = { projectId: string; sprints: BacklogSprint[]; tasks: TaskView[]; canManage: boolean; today: string };
type DialogState = { kind: "start" | "edit" | "complete" | "delete"; sprint: BacklogSprint } | null;

export function Backlog({ projectId, sprints, tasks, canManage, today }: Props) {
  const [lists, setLists] = useState<Lists>(() => buildLists(sprints, tasks));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [, start] = useTransition();
  const origin = useRef<Lists | null>(null);
  const router = useRouter();
  const dndId = useId();

  useEffect(() => setLists(buildLists(sprints, tasks)), [sprints, tasks]);

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const targets: Target[] = useMemo(() => [...sprints.map((s) => ({ id: s.id, label: s.name })), { id: BACKLOG, label: "Backlog" }], [sprints]);
  const hasActive = sprints.some((s) => s.state === "ACTIVE");

  // Prefer the row under the pointer; fall back to the section, then to the nearest row (keyboard dragging).
  const collision: CollisionDetection = (args) => {
    const hits = pointerWithin(args);
    const rows = hits.filter((h) => !(String(h.id) in lists));
    if (rows.length) return rows;
    if (hits.length) return hits;
    return closestCenter(args);
  };

  function persist(taskId: string, next: Lists, before: Lists) {
    const container = containerOf(next, taskId);
    if (!container) return;
    const list = next[container]!;
    const i = list.indexOf(taskId);
    setError(null);
    start(async () => {
      const res = await moveTaskAction(taskId, {
        sprintId: container === BACKLOG ? null : container,
        afterId: list[i - 1] ?? null,
        beforeId: list[i + 1] ?? null,
      });
      if (!res.ok) {
        setLists(before);
        setError(res.error);
      }
      router.refresh();
    });
  }

  function onDragOver(e: DragOverEvent) {
    if (!e.over) return;
    const id = String(e.active.id);
    const overId = String(e.over.id);
    const translated = e.active.rect.current.translated;
    const overRect = e.over.rect;
    setLists((prev) => {
      const from = containerOf(prev, id);
      const to = overId in prev ? overId : containerOf(prev, overId);
      if (!from || !to || from === to) return prev;
      const dest = prev[to]!;
      let index = dest.length;
      if (!(overId in prev)) {
        const below = translated ? translated.top > overRect.top + overRect.height / 2 : false;
        index = dest.indexOf(overId) + (below ? 1 : 0);
      }
      return { ...prev, [from]: prev[from]!.filter((x) => x !== id), [to]: [...dest.slice(0, index), id, ...dest.slice(index)] };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const before = origin.current ?? lists;
    origin.current = null;
    setActiveId(null);
    if (!e.over) {
      setLists(before);
      return;
    }
    const id = String(e.active.id);
    const overId = String(e.over.id);
    const container = containerOf(lists, id);
    if (!container) return;
    let next = lists;
    if (overId !== id && !(overId in lists) && containerOf(lists, overId) === container) {
      const items = lists[container]!;
      next = { ...lists, [container]: arrayMove(items, items.indexOf(id), items.indexOf(overId)) };
      setLists(next);
    }
    const was = containerOf(before, id);
    if (was === container && before[was]!.indexOf(id) === next[container]!.indexOf(id)) return;
    persist(id, next, before);
  }

  /** Non-drag alternative: send a task to the end of another section. */
  function moveTo(taskId: string, target: string) {
    const from = containerOf(lists, taskId);
    if (!from || from === target || !(target in lists)) return;
    const next = { ...lists, [from]: lists[from]!.filter((x) => x !== taskId), [target]: [...lists[target]!, taskId] };
    setLists(next);
    persist(taskId, next, lists);
  }

  const active = activeId ? byId.get(activeId) : null;
  const sections: { id: string; sprint: BacklogSprint | null }[] = [...sprints.map((s) => ({ id: s.id, sprint: s })), { id: BACKLOG, sprint: null }];

  return (
    <div>
      {error && (
        <div className="mb-3">
          <ErrorNote>{`${error} The task was put back where it was.`}</ErrorNote>
        </div>
      )}
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={(e) => {
          origin.current = lists;
          setActiveId(String(e.active.id));
        }}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          if (origin.current) setLists(origin.current);
          origin.current = null;
          setActiveId(null);
        }}
      >
        <div className="space-y-7">
          {sections.map(({ id, sprint }) => (
            <Section
              key={id}
              id={id}
              sprint={sprint}
              projectId={projectId}
              tasks={(lists[id] ?? []).map((x) => byId.get(x)).filter((t): t is TaskView => Boolean(t))}
              targets={targets.filter((t) => t.id !== id)}
              onMove={moveTo}
              canManage={canManage}
              hasActive={hasActive}
              hasSprints={sprints.length > 0}
              onDialog={(kind) => sprint && setDialog({ kind, sprint })}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{active ? <RowBody task={active} overlay /> : null}</DragOverlay>
      </DndContext>

      {dialog && (dialog.kind === "start" || dialog.kind === "edit") && (
        <SprintFormDialog key={`${dialog.kind}-${dialog.sprint.id}`} kind={dialog.kind} sprint={dialog.sprint} today={today} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "complete" && (
        <CompleteDialog
          sprint={dialog.sprint}
          tasks={(lists[dialog.sprint.id] ?? []).map((x) => byId.get(x)).filter((t): t is TaskView => Boolean(t))}
          planned={sprints.filter((s) => s.state === "PLANNED")}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "delete" && <DeleteDialog sprint={dialog.sprint} taskCount={(lists[dialog.sprint.id] ?? []).length} onClose={() => setDialog(null)} />}
    </div>
  );
}

/* ---------- one section: a sprint or the backlog ---------- */

function Section({
  id,
  sprint,
  projectId,
  tasks,
  targets,
  onMove,
  canManage,
  hasActive,
  hasSprints,
  onDialog,
}: {
  id: string;
  sprint: BacklogSprint | null;
  projectId: string;
  tasks: TaskView[];
  targets: Target[];
  onMove: (taskId: string, target: string) => void;
  canManage: boolean;
  hasActive: boolean;
  hasSprints: boolean;
  onDialog: (kind: "start" | "edit" | "complete" | "delete") => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const total = sumPoints(tasks);
  const title = sprint?.name ?? "Backlog";

  return (
    <section aria-label={title}>
      <header className="mb-2.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <SectionTitle
              className="!mb-0"
              help={sprint ? "sprint" : "Tasks not planned into any sprint, in priority order. Finished tasks are hidden here. Drag a task up into a sprint to plan it."}
              legends={sprint ? [{ title: "Sprint states", items: SPRINT_STATE }] : undefined}
            >
              <span className="break-words">{title}</span>
            </SectionTitle>
            {sprint && <SprintBadge value={sprint.state} />}
            <span className="text-[12.5px] tabular-nums text-muted">
              {tasks.length} task{tasks.length === 1 ? "" : "s"} · {pts(total)}
            </span>
          </div>
          {sprint && (
            <p className="mt-1 text-[12.5px] text-muted">
              {sprint.startDate && sprint.endDate ? `${fmtDate(sprint.startDate, "UTC")} - ${fmtDate(sprint.endDate, "UTC")}` : "No dates yet - they are set when the sprint starts"}
              {sprint.goal ? <span className="text-ink"> · Goal: {sprint.goal}</span> : null}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <NewWorkButton label="Add task" projectId={projectId} sprintId={sprint?.id} variant="soft" size="sm" />
          {sprint && canManage && (
            <>
              {sprint.state === "PLANNED" && (
                <Button
                  size="sm"
                  disabled={hasActive}
                  title={hasActive ? "Complete the active sprint before starting another one" : undefined}
                  onClick={() => onDialog("start")}
                >
                  Start sprint
                </Button>
              )}
              {sprint.state === "ACTIVE" && (
                <Button size="sm" onClick={() => onDialog("complete")}>
                  Complete sprint
                </Button>
              )}
              <Button size="sm" variant="ghost" aria-label={`Edit ${sprint.name}`} title="Edit sprint" className="!w-8 !px-0" onClick={() => onDialog("edit")}>
                <Pencil size={14} aria-hidden />
              </Button>
              {sprint.state === "PLANNED" && (
                <Button size="sm" variant="ghost" aria-label={`Delete ${sprint.name}`} title="Delete sprint" className="!w-8 !px-0" onClick={() => onDialog("delete")}>
                  <Trash2 size={14} aria-hidden />
                </Button>
              )}
            </>
          )}
        </div>
      </header>

      <div ref={setNodeRef} className={cn("rounded-3xl bg-surface p-2 transition-colors", isOver && "bg-line")}>
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex min-h-[52px] flex-col gap-1.5">
            {tasks.map((t) => (
              <SortableRow key={t.id} task={t} targets={targets} onMove={onMove} />
            ))}
            {!tasks.length && (
              <li className="px-3 py-4 text-center text-[12.5px] text-faint">
                {sprint
                  ? "No tasks in this sprint yet. Drag tasks here from the backlog, or use \"Move to…\" on a task."
                  : hasSprints
                    ? "The backlog is empty. Everything unfinished is planned in a sprint."
                    : "Nothing here yet. Add the first task with \"Add task\"."}
              </li>
            )}
          </ul>
        </SortableContext>
      </div>
    </section>
  );
}

function SortableRow({ task, targets, onMove }: { task: TaskView; targets: Target[]; onMove: (taskId: string, target: string) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(isDragging && "opacity-30")}>
      <RowBody
        task={task}
        targets={targets}
        onMove={onMove}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder: ${task.title}`}
            title="Drag to reorder or move to a sprint"
            className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-faint hover:bg-surface hover:text-ink active:cursor-grabbing"
          >
            <GripVertical size={15} aria-hidden />
          </button>
        }
      />
    </li>
  );
}

function RowBody({
  task,
  handle,
  targets,
  onMove,
  overlay,
}: {
  task: TaskView;
  handle?: ReactNode;
  targets?: Target[];
  onMove?: (taskId: string, target: string) => void;
  overlay?: boolean;
}) {
  const { openTask } = useApp();
  const done = task.statusCategory === "DONE";
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-bg py-1.5 pl-1.5 pr-2.5", overlay && "rotate-1 opacity-95")}>
      {handle ?? <span className="h-8 w-6 shrink-0" aria-hidden />}
      <button type="button" onClick={() => openTask(task.id)} className="flex min-w-[150px] flex-1 items-center gap-2 text-left">
        <TypeIcon type={task.type} size={18} />
        <span className="shrink-0 text-[11.5px] font-semibold tabular-nums text-faint">{task.key}</span>
        <span className={cn("min-w-0 truncate text-[13.5px] font-medium hover:underline", done && "text-muted line-through")}>{task.title}</span>
      </button>
      <div className="flex flex-wrap items-center gap-1.5 pl-8 sm:pl-0">
        {task.epicTitle && (
          <Badge tone="lilac" className="max-w-[150px]">
            <span className="truncate" title={`Campaign / epic: ${task.epicTitle}`}>
              {task.epicTitle}
            </span>
          </Badge>
        )}
        {task.sprintId && <StatusBadge category={task.statusCategory} name={task.statusName} />}
        <PriorityBadge value={task.priority} />
        <span
          className={cn("inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-semibold tabular-nums", task.storyPoints != null ? "bg-surface text-ink" : "bg-surface text-faint")}
          title={task.storyPoints != null ? `${task.storyPoints} story points` : "No story point estimate yet"}
        >
          {task.storyPoints ?? "-"}
        </span>
        <Avatar name={task.assigneeName} size={22} />
        {!overlay && targets && targets.length > 0 && onMove && (
          <select
            className="field !w-[104px] !rounded-full !py-1 !pl-2.5 text-[12px]"
            aria-label={`Move ${task.title} to another section`}
            value=""
            onChange={(e) => {
              if (e.target.value) onMove(task.id, e.target.value);
            }}
          >
            <option value="">Move to…</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/* ---------- sprint dialogs ---------- */

function SprintFormDialog({ kind, sprint, today, onClose }: { kind: "start" | "edit"; sprint: BacklogSprint; today: string; onClose: () => void }) {
  const { pending, error, act } = useAct();
  const starting = kind === "start";
  const startDefault = sprint.startDate?.slice(0, 10) ?? (starting ? today : "");
  const endDefault = sprint.endDate?.slice(0, 10) ?? (starting ? addDays(startDefault || today, 14) : "");
  const datesRequired = starting || sprint.state === "ACTIVE";

  function submit(form: FormData) {
    const values = {
      name: String(form.get("name") ?? ""),
      goal: String(form.get("goal") ?? ""),
      startDate: String(form.get("startDate") ?? ""),
      endDate: String(form.get("endDate") ?? ""),
    };
    act(() => (starting ? startSprintAction(sprint.id, values) : updateSprintAction(sprint.id, values)), onClose);
  }

  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title={starting ? `Start ${sprint.name}` : `Edit ${sprint.name}`}
      description={starting ? "The team commits to the tasks in this sprint. It becomes the project's board, and the burndown chart starts today." : undefined}
    >
      <form action={submit} className="space-y-4">
        <Field label="Sprint name" required help="sprint">
          <input name="name" className="field" required maxLength={80} defaultValue={sprint.name} />
        </Field>
        <Field label="Sprint goal" help="sprintGoal" hint="Optional. For example: Launch the Diwali campaign creatives.">
          <textarea name="goal" className="field min-h-[64px]" maxLength={500} defaultValue={sprint.goal} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" required={datesRequired} hint={starting ? "Defaults to today." : undefined}>
            <input name="startDate" type="date" className="field" required={datesRequired} defaultValue={startDefault} />
          </Field>
          <Field label="End date" required={datesRequired} hint={starting ? "Defaults to two weeks after the start." : "Must be on or after the start date."}>
            <input name="endDate" type="date" className="field" required={datesRequired} defaultValue={endDefault} />
          </Field>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : starting ? "Start sprint" : "Save changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CompleteDialog({ sprint, tasks, planned, onClose }: { sprint: BacklogSprint; tasks: TaskView[]; planned: BacklogSprint[]; onClose: () => void }) {
  const { pending, error, act } = useAct();
  const [destination, setDestination] = useState("");
  const done = tasks.filter((t) => t.statusCategory === "DONE");
  const open = tasks.filter((t) => t.statusCategory !== "DONE");

  return (
    <Modal open onOpenChange={(v) => !v && onClose()} title={`Complete ${sprint.name}`} description="Finished tasks stay with this sprint and count towards velocity. Unfinished tasks move on.">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="tone-mint rounded-2xl p-4">
            <p className="text-[12.5px] font-semibold opacity-80">Done</p>
            <p className="font-display mt-1 text-[26px] font-semibold leading-none tabular-nums">{done.length}</p>
            <p className="mt-1.5 text-[12px] opacity-80">
              task{done.length === 1 ? "" : "s"} · {pts(sumPoints(done))}
            </p>
          </div>
          <div className={cn("rounded-2xl p-4", open.length ? "tone-peach" : "tone-sand")}>
            <p className="text-[12.5px] font-semibold opacity-80">Not done</p>
            <p className="font-display mt-1 text-[26px] font-semibold leading-none tabular-nums">{open.length}</p>
            <p className="mt-1.5 text-[12px] opacity-80">
              task{open.length === 1 ? "" : "s"} · {pts(sumPoints(open))}
            </p>
          </div>
        </div>
        {open.length > 0 ? (
          <Field label="Move unfinished tasks to" help="Where the tasks that are not done should go. The backlog keeps them unplanned; a planned sprint carries them straight into the next one." hint="Subtasks follow the same rule.">
            <select className="field" value={destination} onChange={(e) => setDestination(e.target.value)}>
              <option value="">Backlog</option>
              {planned.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="text-[13px] text-muted">Every task in this sprint is done. Nothing needs to move.</p>
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={pending} onClick={() => act(() => completeSprintAction(sprint.id, destination || null), onClose)}>
            {pending ? "Completing…" : "Complete sprint"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function DeleteDialog({ sprint, taskCount, onClose }: { sprint: BacklogSprint; taskCount: number; onClose: () => void }) {
  const { pending, error, act } = useAct();
  return (
    <Modal open onOpenChange={(v) => !v && onClose()} title={`Delete ${sprint.name}?`}>
      <div className="space-y-4">
        <p className="text-[13.5px] text-muted">
          {taskCount ? `The ${taskCount} task${taskCount === 1 ? "" : "s"} in this sprint will return to the backlog. No tasks are deleted.` : "This sprint has no tasks. Deleting it cannot be undone."}
        </p>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={pending} onClick={() => act(() => deleteSprintAction(sprint.id), onClose)}>
            {pending ? "Deleting…" : "Delete sprint"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
