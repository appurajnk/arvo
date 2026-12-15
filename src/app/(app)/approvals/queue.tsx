"use client";

import { Check, MessageSquareWarning, Paperclip } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approvalAction } from "@/app/actions/tasks";
import { Avatar, Button, Field } from "@/components/ui/core";
import { ApprovalBadge, TypeIcon } from "@/components/ui/badges";
import { Modal } from "@/components/ui/dialog";
import { useApp } from "@/components/task/provider";
import { fmtDate } from "@/lib/format";
import type { TaskView } from "@/lib/task-service";

/** Tasks awaiting sign-off, with approve / request-changes actions for reviewers. */
export function ApprovalQueue({ tasks, canApprove }: { tasks: TaskView[]; canApprove: boolean }) {
  const { openTask } = useApp();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState<TaskView | null>(null);
  const router = useRouter();

  function decide(id: string, action: "approve" | "changes", note?: string) {
    setError(null);
    start(async () => {
      const res = await approvalAction(id, action, note);
      if (!res.ok) setError(res.error);
      else setChanging(null);
      router.refresh();
    });
  }

  return (
    <div>
      {error && (
        <p role="alert" className="tone-rose mb-3 rounded-2xl px-4 py-2.5 text-[13px] font-medium">
          {error}
        </p>
      )}
      <ul className="space-y-2">
        {tasks.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-3xl bg-surface px-4 py-3.5">
            <TypeIcon type={t.type} />
            <div className="min-w-[200px] flex-1">
              <button type="button" onClick={() => openTask(t.id)} className="text-left text-[14px] font-semibold hover:underline">
                {t.title}
              </button>
              <p className="text-[12px] text-faint">
                {[t.key, t.clientName, t.epicTitle, t.dueDate ? `due ${fmtDate(t.dueDate, "UTC")}` : null].filter(Boolean).join(" · ")}
                {t.attachmentCount > 0 && (
                  <span className="ml-2 inline-flex items-center gap-0.5" title="Attached files">
                    <Paperclip size={11} aria-hidden />
                    {t.attachmentCount}
                  </span>
                )}
              </p>
            </div>
            <span className="flex items-center gap-2 text-[12.5px]">
              <Avatar name={t.assigneeName} />
              {t.assigneeName ?? "Unassigned"}
            </span>
            <ApprovalBadge value={t.approvalStatus} />
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => openTask(t.id)}>
                Open
              </Button>
              {canApprove && (
                <>
                  <Button size="sm" variant="soft" disabled={pending} onClick={() => { setError(null); setChanging(t); }}>
                    <MessageSquareWarning size={14} aria-hidden /> Request changes
                  </Button>
                  <Button size="sm" disabled={pending} onClick={() => decide(t.id, "approve")}>
                    <Check size={14} aria-hidden /> Approve
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Modal open={changing !== null} onOpenChange={(v) => !v && setChanging(null)} title="Request changes" description={changing ? `“${changing.title}” goes back to ${changing.assigneeName ?? "the assignee"}.` : undefined}>
        <form
          action={(form) => {
            if (changing) decide(changing.id, "changes", String(form.get("note") ?? ""));
          }}
          className="space-y-4"
        >
          <Field label="What needs to change?" required help="Your note is added to the task as a comment and sent to the assignee as a notification.">
            <textarea name="note" rows={4} className="field" required maxLength={2000} autoFocus placeholder="Be specific so it can be fixed in one round." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="soft" onClick={() => setChanging(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Sending…" : "Send back"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
