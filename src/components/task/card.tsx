"use client";

import { CalendarDays, MessageSquare, Paperclip, Pause, Play, Timer } from "lucide-react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateTaskAction } from "@/app/actions/tasks";
import type { TaskView } from "@/lib/task-service";
import { dayKey, fmtClock, fmtDate } from "@/lib/format";
import { TASK_TYPE } from "@/lib/help";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/core";
import { ApprovalBadge, OverdueBadge, PriorityBadge, TypeIcon } from "@/components/ui/badges";
import { useApp } from "./provider";

export function overdue(t: Pick<TaskView, "dueDate" | "statusCategory">, timezone: string) {
  return Boolean(t.dueDate) && t.statusCategory !== "DONE" && t.dueDate!.slice(0, 10) < dayKey(new Date(), timezone);
}

/** A task as a pastel card. Used on boards and in the backlog. */
export function TaskCard({ task, compact, className }: { task: TaskView; compact?: boolean; className?: string }) {
  const { openTask, timezone, flash } = useApp();
  const [busy, start] = useTransition();
  const router = useRouter();
  const late = overdue(task, timezone);
  const timed = task.type !== "EPIC" && task.statusCategory === "IN_PROGRESS";
  const tracked = task.workSeconds + (task.activeSince ? Math.max(0, Math.round((Date.now() - new Date(task.activeSince).getTime()) / 1000)) : 0);
  const togglePause = () =>
    start(async () => {
      const res = await updateTaskAction(task.id, { paused: !task.paused });
      if (!res.ok) flash(res.error);
      router.refresh();
    });
  const tone = TASK_TYPE[task.type]?.tone ?? "sky";
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openTask(task.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter") openTask(task.id);
      }}
      className={cn("lift w-full cursor-pointer rounded-2xl text-left", `tone-${tone}`, compact ? "px-3 py-2" : "p-3.5", className)}
    >
      <div className="flex items-start gap-2">
        <TypeIcon type={task.type} size={18} />
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold leading-snug text-ink">{task.title}</p>
          {!compact && (task.clientName || task.epicTitle) && (
            <p className="mt-0.5 truncate text-[12px] opacity-80">{[task.clientName, task.epicTitle].filter(Boolean).join(" · ")}</p>
          )}
        </div>
        {compact && <Avatar name={task.assigneeName} size={22} />}
      </div>
      {!compact && (
        <>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <PriorityBadge value={task.priority} />
            {task.approvalStatus !== "NOT_SUBMITTED" && <ApprovalBadge value={task.approvalStatus} />}
            {late && <OverdueBadge />}
            {task.paused && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/15 px-2 py-0.5 text-[11.5px] font-semibold" title="The timer is stopped. Press Resume to carry on.">
                <Pause size={11} aria-hidden /> Paused
              </span>
            )}
          </div>
          {timed && (
            <div className="mt-2 flex items-center gap-2 text-[11.5px]">
              <span className="inline-flex items-center gap-1 font-semibold tabular-nums" title={task.paused ? "Time worked so far (timer paused)" : "Time worked so far (timer running)"} suppressHydrationWarning>
                <Timer size={12} aria-hidden /> {fmtClock(tracked)}
              </span>
              <button
                type="button"
                disabled={busy}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  togglePause();
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-full bg-black/10 px-2.5 py-1 font-semibold hover:bg-black/20 disabled:opacity-50"
              >
                {task.paused ? <Play size={11} aria-hidden /> : <Pause size={11} aria-hidden />}
                {task.paused ? "Resume" : "Pause"}
              </button>
            </div>
          )}
          <div className="mt-2.5 flex items-center gap-3 text-[11.5px] opacity-80">
            {task.key && <span className="font-semibold tabular-nums">{task.key}</span>}
            {task.dueDate && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} aria-hidden />
                {fmtDate(task.dueDate, "UTC")}
              </span>
            )}
            {task.commentCount > 0 && (
              <span className="inline-flex items-center gap-1" title="Comments">
                <MessageSquare size={12} aria-hidden />
                {task.commentCount}
              </span>
            )}
            {task.attachmentCount > 0 && (
              <span className="inline-flex items-center gap-1" title="Attachments">
                <Paperclip size={12} aria-hidden />
                {task.attachmentCount}
              </span>
            )}
            <span className="ml-auto flex items-center gap-1.5">
              {task.storyPoints != null && (
                <span className="rounded-full bg-black/10 px-1.5 py-px font-semibold tabular-nums" title="Story points">
                  {task.storyPoints}
                </span>
              )}
              <Avatar name={task.assigneeName} size={22} />
            </span>
          </div>
        </>
      )}
    </div>
  );
}
