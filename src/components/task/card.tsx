"use client";

import { CalendarDays, MessageSquare, Paperclip } from "lucide-react";
import type { TaskView } from "@/lib/task-service";
import { dayKey, fmtDate } from "@/lib/format";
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
  const { openTask, timezone } = useApp();
  const late = overdue(task, timezone);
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
          </div>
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
