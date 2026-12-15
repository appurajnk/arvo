"use client";

import { ChevronDown, Download, Paperclip, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  approvalAction,
  commentAction,
  confirmUploadAction,
  deleteAttachmentAction,
  deleteTaskAction,
  loadTaskDetail,
  loadTaskOptions,
  requestUploadAction,
  updateTaskAction,
  type TaskPatchValues,
} from "@/app/actions/tasks";
import type { TaskDetail, TaskOptions } from "@/lib/task-service";
import { APPROVAL, CAMPAIGN_STATUS, PRIORITY, PROMO_TYPE, STATUS, TASK_TYPE } from "@/lib/help";
import { fmtDateTime, toDateInput } from "@/lib/format";
import { Avatar, Button, Field, SectionTitle } from "@/components/ui/core";
import { ApprovalBadge, OverdueBadge, StatusBadge, TypeIcon } from "@/components/ui/badges";
import { SidePanel } from "@/components/ui/dialog";
import { useApp } from "./provider";
import { overdue } from "./card";

const entries = <T extends Record<string, { label: string }>>(o: T) => Object.entries(o).map(([k, v]) => [k, v.label] as const);

/** The task side panel: every detail of a task, editable in place. */
export function TaskPanel({ taskId, onClose, onOpenTask }: { taskId: string | null; onClose: () => void; onOpenTask: (id: string) => void }) {
  const { timezone, newTask } = useApp();
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [options, setOptions] = useState<TaskOptions | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "missing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [showHistory, setShowHistory] = useState(false);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async (id: string) => {
    const d = await loadTaskDetail(id);
    setDetail(d);
    setState(d ? "idle" : "missing");
  }, []);

  useEffect(() => {
    if (!taskId) {
      setDetail(null);
      setState("idle");
      return;
    }
    setError(null);
    setState("loading");
    setShowHistory(false);
    void reload(taskId);
    void loadTaskOptions().then(setOptions);
  }, [taskId, reload]);

  function act(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else if (after) return after();
      if (taskId) await reload(taskId);
      router.refresh();
    });
  }
  const save = (patch: TaskPatchValues) => act(() => updateTaskAction(taskId!, patch));

  async function upload(files: FileList | null) {
    if (!files?.length || !taskId) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const req = await requestUploadAction(taskId, file.name, file.type, file.size);
        if (!req.ok) throw new Error(req.error);
        const put = await fetch(req.data.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "application/octet-stream" } });
        if (!put.ok) throw new Error("The file could not be uploaded to storage. Check the bucket's CORS settings.");
        const done = await confirmUploadAction(taskId, req.data.key, file.name, file.type, file.size);
        if (!done.ok) throw new Error(done.error);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
      await reload(taskId);
      router.refresh();
    }
  }

  const t = detail?.task;
  const ro = !detail?.canEdit || pending;

  return (
    <SidePanel
      open={taskId !== null}
      onOpenChange={(v) => !v && onClose()}
      title={
        t ? (
          <div className="flex items-center gap-2 text-[12.5px] text-muted">
            <TypeIcon type={t.type} />
            <span className="font-semibold">{t.isCampaign ? "Campaign" : TASK_TYPE[t.type]?.label}</span>
            {t.key && <span className="tabular-nums">· {t.key}</span>}
            {t.parentId && (
              <button type="button" className="truncate underline" onClick={() => onOpenTask(t.parentId!)}>
                in {t.parentTitle}
              </button>
            )}
          </div>
        ) : (
          <span className="text-muted">{state === "missing" ? "Task not available" : "Loading…"}</span>
        )
      }
    >
      {state === "missing" && <p className="rounded-2xl bg-surface p-5 text-muted">This task was deleted, or your current role is not allowed to see it.</p>}
      {state === "loading" && !detail && <div className="h-40 animate-pulse rounded-3xl bg-surface" />}
      {detail && t && (
        <div className="space-y-6">
          <div>
            <input
              key={`${t.id}-title-${t.title}`}
              defaultValue={t.title}
              disabled={ro}
              aria-label="Title"
              maxLength={200}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== t.title) save({ title: v });
              }}
              className="font-display w-full rounded-xl bg-transparent px-1 py-0.5 text-[22px] font-semibold leading-tight outline-none focus-visible:bg-field"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
              <StatusBadge category={t.statusCategory} name={t.statusName} />
              {t.type !== "EPIC" && <ApprovalBadge value={t.approvalStatus} />}
              {overdue(t, timezone) && <OverdueBadge />}
              {!detail.canEdit && <span className="text-[12px] text-faint">View only for your role</span>}
            </div>
          </div>

          {error && (
            <p role="alert" className="tone-rose rounded-2xl px-4 py-2 text-[13px] font-medium">
              {error}
            </p>
          )}

          <div className="grid gap-4 rounded-3xl bg-surface p-4 sm:grid-cols-2">
            <Field label="Status" help="taskStatus" legends={[{ title: "Status groups", items: STATUS }]}>
              {detail.statuses.length ? (
                <select className="field" disabled={ro} value={t.workflowStatusId ?? ""} onChange={(e) => save({ workflowStatusId: e.target.value })}>
                  {detail.statuses.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select className="field" disabled={ro} value={t.statusCategory} onChange={(e) => save({ statusCategory: e.target.value as "TODO" })}>
                  {entries(STATUS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t.type === "EPIC" ? "Owner" : "Assignee"} help="taskAssignee">
              <select className="field" disabled={ro} value={t.assigneeId ?? ""} onChange={(e) => save({ assigneeId: e.target.value || null })}>
                <option value="">Unassigned</option>
                {options?.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.isCampaign ? "End date" : "Due date"} help={t.isCampaign ? "campaignDates" : "taskDue"}>
              <input
                type="date"
                className="field"
                disabled={ro}
                key={`due-${t.dueDate}`}
                defaultValue={toDateInput(t.dueDate)}
                onBlur={(e) => {
                  const v = e.target.value || null;
                  if ((v ?? "") !== toDateInput(t.dueDate)) save({ dueDate: v, ...(t.isCampaign ? { campaign: { endDate: v } } : {}) });
                }}
              />
            </Field>
            <Field label="Priority" help="taskPriority" legends={[{ title: "Priorities", items: PRIORITY }]}>
              <select className="field" disabled={ro} value={t.priority} onChange={(e) => save({ priority: e.target.value as "LOW" })}>
                {entries(PRIORITY).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Client brand" help="taskClient">
              <select className="field" disabled={ro} value={t.clientId ?? ""} onChange={(e) => save({ clientId: e.target.value || null })}>
                <option value="">None / internal</option>
                {options?.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>

            {t.type !== "EPIC" && (
              <Field label="Channel" help="taskChannel">
                <select className="field" disabled={ro} value={t.channelId ?? ""} onChange={(e) => save({ channelId: e.target.value || null })}>
                  <option value="">None</option>
                  {options?.channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {t.type !== "EPIC" && t.type !== "SUBTASK" && (
              <>
                <Field label="Project" help="taskProject" hint={t.projectId ? undefined : "Standalone. Choose a project to plan it in a backlog and sprints."}>
                  <select
                    className="field"
                    disabled={ro}
                    value={t.projectId ?? ""}
                    onChange={(e) => {
                      if (e.target.value) save({ projectId: e.target.value });
                    }}
                  >
                    {!t.projectId && <option value="">No project (quick assignment)</option>}
                    {options?.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.key} · {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Campaign" help="taskCampaign">
                  <select className="field" disabled={ro} value={t.epicId ?? ""} onChange={(e) => save({ epicId: e.target.value || null })}>
                    <option value="">No campaign</option>
                    {(t.projectId ? detail.epics : (options?.epics ?? [])).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Type" help="taskType" legends={[{ title: "Task types", items: TASK_TYPE }]}>
                  <select className="field" disabled={ro} value={t.type} onChange={(e) => save({ type: e.target.value as "TASK" })}>
                    <option value="TASK">Task</option>
                    <option value="STORY">Story</option>
                    <option value="BUG">Bug</option>
                  </select>
                </Field>
              </>
            )}

            {t.projectId && t.type !== "EPIC" && (
              <>
                <Field label="Sprint" help="taskSprint">
                  <select className="field" disabled={ro} value={t.sprintId ?? ""} onChange={(e) => save({ sprintId: e.target.value || null })}>
                    <option value="">Backlog</option>
                    {detail.sprints.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.state === "ACTIVE" ? " (active)" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Story points" help="storyPoints">
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    inputMode="decimal"
                    className="field"
                    disabled={ro}
                    key={`pts-${t.storyPoints}`}
                    defaultValue={t.storyPoints ?? ""}
                    onBlur={(e) => {
                      const v = e.target.value === "" ? null : Number(e.target.value);
                      if (v !== t.storyPoints) save({ storyPoints: v });
                    }}
                  />
                </Field>
              </>
            )}

            {t.campaign && (
              <>
                <Field label="Promotion type" help="promoType" legends={[{ title: "Promotion types", items: PROMO_TYPE }]}>
                  <select className="field" disabled={ro} value={t.campaign.promoType} onChange={(e) => save({ campaign: { promoType: e.target.value as "DIGITAL" } })}>
                    {entries(PROMO_TYPE).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Campaign status" help="Where the campaign is in its life." legends={[{ title: "Campaign statuses", items: CAMPAIGN_STATUS }]}>
                  <select className="field" disabled={ro} value={t.campaign.status} onChange={(e) => save({ campaign: { status: e.target.value as "ACTIVE" } })}>
                    {entries(CAMPAIGN_STATUS).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Start date" help="campaignDates">
                  <input
                    type="date"
                    className="field"
                    disabled={ro}
                    key={`cs-${t.campaign.startDate}`}
                    defaultValue={toDateInput(t.campaign.startDate)}
                    onBlur={(e) => {
                      if (e.target.value !== toDateInput(t.campaign!.startDate)) save({ campaign: { startDate: e.target.value || null } });
                    }}
                  />
                </Field>
                <Field label="Budget" help="budget">
                  <input
                    type="number"
                    min={0}
                    className="field"
                    disabled={ro}
                    key={`cb-${t.campaign.budget}`}
                    defaultValue={t.campaign.budget}
                    onBlur={(e) => {
                      if (Number(e.target.value) !== t.campaign!.budget) save({ campaign: { budget: Number(e.target.value || 0) } });
                    }}
                  />
                </Field>
              </>
            )}
          </div>

          <section>
            <SectionTitle>Description</SectionTitle>
            <textarea
              key={`${t.id}-desc`}
              defaultValue={t.description}
              disabled={ro}
              rows={4}
              maxLength={10000}
              placeholder={detail.canEdit ? "Add a brief, links or notes…" : "No description."}
              onBlur={(e) => {
                if (e.target.value !== t.description) save({ description: e.target.value });
              }}
              className="field"
            />
          </section>

          {t.type !== "EPIC" && (
            <section>
              <SectionTitle help="taskApproval" legends={[{ title: "Approval states", items: APPROVAL }]}>
                Approval
              </SectionTitle>
              <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-surface p-4">
                <ApprovalBadge value={t.approvalStatus} />
                <span className="flex-1" />
                {detail.canEdit && (t.approvalStatus === "NOT_SUBMITTED" || t.approvalStatus === "CHANGES_REQUESTED") && (
                  <Button size="sm" disabled={pending} onClick={() => act(() => approvalAction(t.id, "submit"))}>
                    Submit for review
                  </Button>
                )}
                {detail.canApprove && t.approvalStatus === "PENDING_REVIEW" && (
                  <>
                    <Button
                      size="sm"
                      variant="soft"
                      disabled={pending}
                      onClick={() => {
                        const note = window.prompt("What needs to change? This is shared as a comment.");
                        if (note !== null) act(() => approvalAction(t.id, "changes", note));
                      }}
                    >
                      Request changes
                    </Button>
                    <Button size="sm" disabled={pending} onClick={() => act(() => approvalAction(t.id, "approve"))}>
                      Approve
                    </Button>
                  </>
                )}
              </div>
            </section>
          )}

          {t.type !== "SUBTASK" && t.type !== "EPIC" && (
            <section>
              <SectionTitle help="taskParent">Subtasks ({detail.subtasks.length})</SectionTitle>
              <div className="space-y-1.5">
                {detail.subtasks.map((s) => (
                  <button key={s.id} type="button" onClick={() => onOpenTask(s.id)} className="flex w-full items-center gap-2.5 rounded-2xl bg-surface px-3 py-2 text-left hover:bg-line">
                    <TypeIcon type="SUBTASK" size={18} />
                    <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
                    <StatusBadge category={s.statusCategory} name={s.statusName} />
                    <Avatar name={s.assigneeName} size={22} />
                  </button>
                ))}
                {detail.canEdit && (
                  <Button size="sm" variant="ghost" onClick={() => newTask({ parentId: t.id, assigneeId: t.assigneeId ?? undefined })}>
                    <Plus size={14} /> Add subtask
                  </Button>
                )}
              </div>
            </section>
          )}

          <section>
            <SectionTitle help="attachments">Attachments ({detail.attachments.length})</SectionTitle>
            <div className="space-y-1.5">
              {detail.attachments.map((a) => (
                <div key={a.id} className="flex items-center gap-2.5 rounded-2xl bg-surface px-3 py-2">
                  <Paperclip size={14} className="shrink-0 text-faint" aria-hidden />
                  <a href={`/api/attachments/${a.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                    {a.name}
                  </a>
                  <span className="shrink-0 text-[11.5px] tabular-nums text-faint">{Math.max(1, Math.round(a.size / 1024))} KB</span>
                  <a href={`/api/attachments/${a.id}`} aria-label={`Download ${a.name}`} className="rounded-full p-1.5 text-muted hover:bg-line">
                    <Download size={14} />
                  </a>
                  {detail.canEdit && (
                    <button
                      type="button"
                      aria-label={`Delete ${a.name}`}
                      className="rounded-full p-1.5 text-muted hover:bg-line"
                      onClick={() => {
                        if (window.confirm(`Delete "${a.name}"?`)) act(() => deleteAttachmentAction(a.id));
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
              <input ref={fileRef} type="file" multiple hidden onChange={(e) => void upload(e.target.files)} />
              <Button size="sm" variant="ghost" disabled={uploading} onClick={() => fileRef.current?.click()}>
                <Plus size={14} /> {uploading ? "Uploading…" : "Add file"}
              </Button>
            </div>
          </section>

          <section>
            <SectionTitle help="comments">Comments ({detail.comments.length})</SectionTitle>
            <div className="space-y-2.5">
              {detail.comments.map((c) => (
                <div key={c.id} className="flex gap-2.5">
                  <Avatar name={c.author} size={28} />
                  <div className="min-w-0 flex-1 rounded-2xl bg-surface px-3.5 py-2.5">
                    <p className="text-[12px] text-faint">
                      <span className="font-semibold text-ink">{c.author}</span> · {fmtDateTime(c.at, timezone)}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words">{c.body}</p>
                  </div>
                </div>
              ))}
              <form
                className="flex items-end gap-2"
                key={detail.comments.length}
                action={(form) => {
                  const body = String(form.get("body") ?? "");
                  if (body.trim()) act(() => commentAction(t.id, body));
                }}
              >
                <label className="flex-1">
                  <span className="sr-only">Write a comment</span>
                  <textarea name="body" rows={2} className="field" maxLength={5000} placeholder="Write a comment… use @Name to notify someone" />
                </label>
                <Button type="submit" size="sm" disabled={pending}>
                  Post
                </Button>
              </form>
            </div>
          </section>

          <section>
            <button type="button" onClick={() => setShowHistory((v) => !v)} className="flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink" aria-expanded={showHistory}>
              <ChevronDown size={15} className={showHistory ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
              History ({detail.history.length})
            </button>
            {showHistory && (
              <ul className="mt-2 space-y-1.5 text-[12.5px] text-muted">
                {detail.history.map((h) => (
                  <li key={h.id}>
                    <span className="font-semibold text-ink">{h.user}</span>{" "}
                    {h.field === "created" ? "created this" : h.field === "attachment" ? `attached ${h.to}` : `changed ${h.field}${h.from ? ` from "${h.from}"` : ""} to "${h.to}"`}
                    <span className="text-faint"> · {fmtDateTime(h.at, timezone)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <footer className="flex items-center justify-between gap-3 pt-2 text-[12px] text-faint">
            <span>
              Created {fmtDateTime(t.createdAt, timezone)}
              {t.reporterName ? ` by ${t.reporterName}` : ""}
            </span>
            {detail.canDelete && (
              <Button
                size="sm"
                variant="danger"
                disabled={pending}
                onClick={() => {
                  const msg = t.type === "EPIC" ? "Delete this campaign? Its tasks are kept but lose the campaign." : "Delete this task and its subtasks? This cannot be undone.";
                  if (window.confirm(msg)) act(() => deleteTaskAction(t.id), () => {
                    onClose();
                    router.refresh();
                  });
                }}
              >
                <Trash2 size={13} /> Delete
              </Button>
            )}
          </footer>
        </div>
      )}
    </SidePanel>
  );
}
