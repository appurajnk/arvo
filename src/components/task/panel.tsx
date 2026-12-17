"use client";

import { Check, Clock, Copy, Pause, Play, Download, ExternalLink, Eye, FolderOpen, Globe, Link2, Lock, Paperclip, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  addLinkAction,
  addRelationAction,
  addWatcherAction,
  approvalAction,
  commentAction,
  confirmUploadAction,
  deleteAttachmentAction,
  deleteLinkAction,
  deleteRelationAction,
  deleteTaskAction,
  deleteWorkLogAction,
  loadTaskDetail,
  loadTaskOptions,
  logWorkAction,
  refreshLinkAction,
  requestUploadAction,
  searchTasksAction,
  updateTaskAction,
  watchAction,
  type TaskPatchValues,
} from "@/app/actions/tasks";
import type { TaskDetail, TaskOptions } from "@/lib/task-service";
import { APPROVAL, CAMPAIGN_STATUS, PRIORITY, PROMO_TYPE, RELATION, RESOLUTION, STATUS, TASK_TYPE, type HelpKey, type Legend } from "@/lib/help";
import { DRIVE_KIND_LABEL } from "@/lib/drive-link";
import { fmtClock, fmtDateTime, fmtDuration, toDateInput } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Avatar, Badge, Bar, Button, SectionTitle } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { ApprovalBadge, OverdueBadge, StatusBadge, TypeIcon } from "@/components/ui/badges";
import { SidePanel } from "@/components/ui/dialog";
import { Sk } from "@/components/ui/skeleton";
import { useApp } from "./provider";
import { overdue } from "./card";

const entries = <T extends Record<string, { label: string }>>(o: T) => Object.entries(o).map(([k, v]) => [k, v.label] as const);

type RelationKind = "blocks" | "blockedBy" | "relates" | "duplicates" | "duplicatedBy";
type Found = { id: string; title: string; type: string; key: string };

/** One line of the Details column: label and (i) on the left, control on the right. */
function Row({ label, help, legends, children }: { label: string; help?: HelpKey | (string & {}); legends?: { title: string; items: Legend }[]; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[116px_minmax(0,1fr)] items-center gap-2">
      <div className="flex items-center gap-1 text-[12px] font-semibold text-muted">
        <span>{label}</span>
        <InfoTip help={help} legends={legends} label={`About ${label}`} />
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function IconButton({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="shrink-0 rounded-full p-1.5 text-muted hover:bg-line hover:text-ink disabled:opacity-50">
      {children}
    </button>
  );
}

/** Labels as removable chips with an input that adds on Enter or comma. */
function LabelEditor({ labels, disabled, onChange }: { labels: string[]; disabled: boolean; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim().replace(/\s+/g, "-").replace(/,/g, "");
    setDraft("");
    if (v && !labels.some((l) => l.toLowerCase() === v.toLowerCase())) onChange([...labels, v]);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {labels.map((l) => (
        <span key={l} className="tone-lilac inline-flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 text-[11.5px] font-semibold">
          {l}
          {!disabled && (
            <button type="button" aria-label={`Remove label ${l}`} onClick={() => onChange(labels.filter((x) => x !== l))} className="rounded-full p-0.5 hover:bg-black/10">
              <X size={11} />
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <input
          value={draft}
          maxLength={30}
          aria-label="Add a label"
          placeholder={labels.length ? "Add…" : "Add a label…"}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          className="min-w-[84px] flex-1 rounded-full bg-transparent px-2 py-1 text-[12.5px] outline-none placeholder:text-faint focus-visible:bg-field"
        />
      )}
      {disabled && !labels.length && <span className="text-[12.5px] text-faint">None</span>}
    </div>
  );
}

/** The task view: main content on the left, a Details column on the right. */
export function TaskPanel({ taskId, onClose, onOpenTask }: { taskId: string | null; onClose: () => void; onOpenTask: (id: string) => void }) {
  const { timezone, newTask } = useApp();
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [options, setOptions] = useState<TaskOptions | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "missing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"comments" | "worklog" | "history">("comments");
  const [form, setForm] = useState<null | "link" | "relation" | "work">(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [relKind, setRelKind] = useState<RelationKind>("blocks");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async (id: string) => {
    const d = await loadTaskDetail(id);
    setDetail(d);
    setState(d ? "idle" : "missing");
  }, []);

  useEffect(() => {
    setError(null);
    setNotice(null);
    setForm(null);
    setQuery("");
    setFound([]);
    setTab("comments");
    if (!taskId) {
      setDetail(null);
      setState("idle");
      return;
    }
    setState("loading");
    void reload(taskId);
    void loadTaskOptions().then(setOptions);
  }, [taskId, reload]);

  // Search for tasks to link, a moment after typing stops.
  useEffect(() => {
    if (form !== "relation" || query.trim().length < 2 || !taskId) {
      setFound([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      void searchTasksAction(query, taskId).then((rows) => live && setFound(rows));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, form, taskId]);

  function act<T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, after?: (data: T) => void | "stop") {
    setError(null);
    setNotice(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else if (after && after(res.data) === "stop") return;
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
  const isEpic = t?.type === "EPIC";
  const done = detail?.subtasks.filter((s) => s.statusCategory === "DONE").length ?? 0;
  const privateNote = "Saved as a plain link. Google asked for sign-in, so the file is not public and has no preview. Share it as 'Anyone with the link' and press refresh to get one.";

  return (
    <SidePanel
      wide
      open={taskId !== null}
      onOpenChange={(v) => !v && onClose()}
      title={
        t && detail ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <nav aria-label="Where this task sits" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
              {t.projectName && <span className="truncate">{t.projectName}</span>}
              {t.epicId && t.epicTitle && (
                <>
                  <span className="text-faint">/</span>
                  <button type="button" className="max-w-[180px] truncate hover:underline" onClick={() => onOpenTask(t.epicId!)}>
                    {t.epicTitle}
                  </button>
                </>
              )}
              {t.parentId && (
                <>
                  <span className="text-faint">/</span>
                  <button type="button" className="max-w-[180px] truncate hover:underline" onClick={() => onOpenTask(t.parentId!)}>
                    {t.parentTitle}
                  </button>
                </>
              )}
              {(t.projectName || t.parentId) && <span className="text-faint">/</span>}
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <TypeIcon type={t.type} />
                {t.key || (t.isCampaign ? "Campaign" : TASK_TYPE[t.type]?.label)}
              </span>
            </nav>
            <Button size="sm" variant={detail.watching ? "soft" : "ghost"} disabled={pending} aria-pressed={detail.watching} onClick={() => act(() => watchAction(t.id, !detail.watching))}>
              <Eye size={14} /> {detail.watching ? "Watching" : "Watch"} · {detail.watchers.length}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}/tasks?open=${t.id}`).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                });
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
        ) : (
          <span className="text-muted">{state === "missing" ? "Task not available" : "Loading…"}</span>
        )
      }
    >
      {state === "missing" && <p className="rounded-2xl bg-surface p-5 text-muted">This task was deleted, or your current role is not allowed to see it.</p>}
      {state === "loading" && !detail && (
        <div role="status" aria-busy="true" className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_348px]">
          <span className="sr-only">Loading task…</span>
          <div className="min-w-0 space-y-6">
            <div>
              <Sk className="h-[34px] w-3/4" />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["w-28", "w-36", "w-32", "w-28"].map((w, i) => (
                  <Sk key={i} className={`h-8 ${w} !rounded-full`} />
                ))}
              </div>
            </div>
            <div>
              <Sk className="mb-3 h-[22px] w-28" />
              <Sk className="h-[150px] w-full !rounded-2xl" />
            </div>
            <div>
              <Sk className="mb-3 h-[22px] w-24" />
              <Sk className="h-[40px] w-full !rounded-2xl" />
              <Sk className="mt-1.5 h-[40px] w-full !rounded-2xl" />
            </div>
            <div>
              <Sk className="mb-3 h-[22px] w-32" />
              <Sk className="h-[40px] w-full !rounded-2xl" />
            </div>
            <div>
              <Sk className="mb-3 h-[22px] w-20" />
              <div className="mb-3 flex gap-1.5">
                {["w-28", "w-24", "w-24"].map((w, i) => (
                  <Sk key={i} className={`h-[31px] ${w} !rounded-full`} />
                ))}
              </div>
              <Sk className="h-[62px] w-full !rounded-2xl" />
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Sk className="mb-1.5 h-[18px] w-14" />
              <Sk className="h-[42px] w-full !rounded-2xl" />
            </div>
            <div className="space-y-2.5 rounded-3xl bg-surface p-4">
              <Sk className="h-[20px] w-16" />
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} className="grid grid-cols-[116px_minmax(0,1fr)] items-center gap-2">
                  <Sk className="h-[18px] w-20" />
                  <Sk className="h-[42px] w-full !rounded-2xl" />
                </div>
              ))}
            </div>
            <div className="space-y-2.5 rounded-3xl bg-surface p-4">
              <Sk className="h-[20px] w-28" />
              <Sk className="h-2.5 w-full !rounded-full" />
              <Sk className="h-[42px] w-full !rounded-2xl" />
            </div>
          </div>
        </div>
      )}
      {detail && t && (
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_348px]">
          {/* ---------------- main column ---------------- */}
          <div className="min-w-0 space-y-6">
            <div>
              <input
                key={`${t.id}-title-${t.title}`}
                defaultValue={t.title}
                disabled={ro}
                aria-label="Summary"
                maxLength={200}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== t.title) save({ title: v });
                }}
                className="font-display w-full rounded-xl bg-transparent px-1 py-0.5 text-[24px] font-semibold leading-tight outline-none focus-visible:bg-field"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
                {t.paused && <Badge tone="butter">Paused</Badge>}
                {!isEpic && <ApprovalBadge value={t.approvalStatus} />}
                {overdue(t, timezone) && <OverdueBadge />}
                {!detail.canEdit && <span className="text-[12px] text-faint">View only for your role</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => void upload(e.target.files)} />
                <Button size="sm" variant="soft" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  <Paperclip size={14} /> {uploading ? "Uploading…" : "Attach file"}
                </Button>
                <Button size="sm" variant="soft" onClick={() => setForm(form === "link" ? null : "link")}>
                  <FolderOpen size={14} /> Add Drive link
                </Button>
                {detail.canEdit && !isEpic && t.type !== "SUBTASK" && (
                  <Button size="sm" variant="soft" onClick={() => newTask({ parentId: t.id, assigneeId: t.assigneeId ?? undefined })}>
                    <Plus size={14} /> Add subtask
                  </Button>
                )}
                {detail.canEdit && (
                  <Button size="sm" variant="soft" onClick={() => setForm(form === "relation" ? null : "relation")}>
                    <Link2 size={14} /> Link task
                  </Button>
                )}
              </div>
            </div>

            {error && (
              <p role="alert" className="tone-rose rounded-2xl px-4 py-2 text-[13px] font-medium">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="tone-butter rounded-2xl px-4 py-2 text-[13px] font-medium">
                {notice}
              </p>
            )}

            <section>
              <SectionTitle>Description</SectionTitle>
              <textarea
                key={`${t.id}-desc`}
                defaultValue={t.description}
                disabled={ro}
                rows={6}
                maxLength={10000}
                placeholder={detail.canEdit ? "Add the brief, acceptance criteria or notes…" : "No description."}
                onBlur={(e) => {
                  if (e.target.value !== t.description) save({ description: e.target.value });
                }}
                className="field"
              />
            </section>

            {t.type !== "SUBTASK" && !isEpic && (detail.subtasks.length > 0 || detail.canEdit) && (
              <section>
                <SectionTitle help="taskParent">
                  Subtasks
                  {detail.subtasks.length > 0 && (
                    <span className="font-normal text-muted">
                      {done} of {detail.subtasks.length} done
                    </span>
                  )}
                </SectionTitle>
                {detail.subtasks.length > 0 && (
                  <div className="mb-2.5">
                    <Bar value={done} max={detail.subtasks.length} tone="mint" />
                  </div>
                )}
                <div className="space-y-1.5">
                  {detail.subtasks.map((s) => (
                    <button key={s.id} type="button" onClick={() => onOpenTask(s.id)} className="flex w-full items-center gap-2.5 rounded-2xl bg-surface px-3 py-2 text-left hover:bg-line">
                      <TypeIcon type="SUBTASK" size={18} />
                      <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
                      <StatusBadge category={s.statusCategory} name={s.statusName} />
                      <Avatar name={s.assigneeName} size={22} />
                    </button>
                  ))}
                  {!detail.subtasks.length && <p className="text-[13px] text-faint">No subtasks yet. Break the work into smaller steps with "Add subtask".</p>}
                </div>
              </section>
            )}

            {(detail.relations.length > 0 || form === "relation") && (
              <section>
                <SectionTitle help="linkedTasks" legends={[{ title: "Link types", items: RELATION }]}>
                  Linked tasks ({detail.relations.length})
                </SectionTitle>
                <div className="space-y-3">
                  {(Object.keys(RELATION) as RelationKind[])
                    .filter((k) => detail.relations.some((r) => r.kind === k))
                    .map((k) => (
                      <div key={k}>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{RELATION[k]!.label}</p>
                        <div className="space-y-1.5">
                          {detail.relations
                            .filter((r) => r.kind === k)
                            .map((r) => (
                              <div key={r.id} className="flex items-center gap-2.5 rounded-2xl bg-surface px-3 py-2">
                                <TypeIcon type={r.task.type} size={18} />
                                <button type="button" onClick={() => onOpenTask(r.task.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
                                  {r.task.key && <span className="shrink-0 text-[12px] tabular-nums text-muted">{r.task.key}</span>}
                                  <span className={cn("truncate font-medium", r.task.statusCategory === "DONE" && "text-muted line-through")}>{r.task.title}</span>
                                </button>
                                <StatusBadge category={r.task.statusCategory} name={r.task.statusName} />
                                <Avatar name={r.task.assigneeName} size={22} />
                                {detail.canEdit && (
                                  <IconButton label={`Remove link to ${r.task.title}`} disabled={pending} onClick={() => act(() => deleteRelationAction(t.id, r.id))}>
                                    <X size={14} />
                                  </IconButton>
                                )}
                              </div>
                            ))}
                        </div>
                      </div>
                    ))}
                  {form === "relation" && (
                    <div className="rounded-3xl bg-surface p-3.5">
                      <div className="grid gap-2 sm:grid-cols-[170px_minmax(0,1fr)_auto]">
                        <select className="field" aria-label="Link type" value={relKind} onChange={(e) => setRelKind(e.target.value as RelationKind)}>
                          {entries(RELATION).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <input className="field" autoFocus aria-label="Find a task" placeholder="Search by title, or a key like FM-12" value={query} onChange={(e) => setQuery(e.target.value)} />
                        <Button size="sm" variant="ghost" className="self-center" onClick={() => setForm(null)}>
                          Cancel
                        </Button>
                      </div>
                      {query.trim().length >= 2 && (
                        <div className="mt-2 space-y-1">
                          {found.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              disabled={pending}
                              onClick={() =>
                                act(() => addRelationAction(t.id, relKind, f.id), () => {
                                  setForm(null);
                                  setQuery("");
                                })
                              }
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-line"
                            >
                              <TypeIcon type={f.type} size={16} />
                              {f.key && <span className="shrink-0 text-[12px] tabular-nums text-muted">{f.key}</span>}
                              <span className="truncate">{f.title}</span>
                            </button>
                          ))}
                          {!found.length && <p className="px-2.5 py-1.5 text-[12.5px] text-faint">No matching tasks you can see.</p>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            <section>
              <SectionTitle help="attachments">Attachments ({detail.attachments.length + detail.links.length})</SectionTitle>
              <div className="space-y-1.5">
                {form === "link" && (
                  <form
                    className="rounded-3xl bg-surface p-3.5"
                    action={(data) => {
                      const url = String(data.get("url") ?? "").trim();
                      if (!url) return;
                      act(() => addLinkAction(t.id, url), (res) => {
                        setForm(null);
                        if (!res.isPublic) setNotice(privateNote);
                      });
                    }}
                  >
                    <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                      Google Drive link <InfoTip help="driveLinks" label="About Google Drive links" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input name="url" type="url" required autoFocus maxLength={2000} className="field min-w-0 flex-1" placeholder="https://drive.google.com/file/d/…" aria-label="Google Drive link" />
                      <Button type="submit" size="sm" disabled={pending}>
                        {pending ? "Checking…" : "Add"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setForm(null)}>
                        Cancel
                      </Button>
                    </div>
                    <p className="mt-1.5 text-[12px] text-faint">Drive, Docs, Sheets, Slides and Forms links are accepted. Public files get a preview card.</p>
                  </form>
                )}

                {detail.links.map((l) => {
                  const kind = DRIVE_KIND_LABEL[l.kind] ?? "Drive file";
                  const name = l.title || kind;
                  return (
                    <div key={l.id} className="flex items-stretch gap-3 rounded-2xl bg-surface p-2.5">
                      {l.isPublic && l.image && (
                        <a href={l.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden className="block w-[132px] shrink-0 overflow-hidden rounded-xl bg-line">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={l.image}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full max-h-[92px] min-h-[74px] w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget.parentElement as HTMLElement).style.display = "none";
                            }}
                          />
                        </a>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-0.5 pl-1">
                        <a href={l.url} target="_blank" rel="noopener noreferrer" className="truncate font-semibold hover:underline">
                          {name}
                        </a>
                        {l.isPublic && l.description && <p className="line-clamp-2 text-[12.5px] text-muted">{l.description}</p>}
                        {!l.isPublic && <p className="truncate text-[12px] text-faint">{l.url}</p>}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-faint">
                          <Badge tone={l.isPublic ? "mint" : "sand"}>
                            {l.isPublic ? <Globe size={11} className="mr-1" aria-hidden /> : <Lock size={11} className="mr-1" aria-hidden />}
                            {l.isPublic ? "Public" : "Restricted"}
                          </Badge>
                          <InfoTip
                            help={l.isPublic ? "Anyone with the link can open this file, so Arvo can show its preview." : "Google asked for sign-in, so there is no preview. The link still opens for people who have access."}
                            label="About this link's access"
                          />
                          <span>{kind}</span>
                          {l.by && <span>· added by {l.by}</span>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center">
                        <a href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name} in Google Drive`} title="Open in Google Drive" className="rounded-full p-1.5 text-muted hover:bg-line hover:text-ink">
                          <ExternalLink size={14} />
                        </a>
                        <IconButton
                          label="Check sharing again and refresh the preview"
                          disabled={pending}
                          onClick={() => act(() => refreshLinkAction(l.id), (res) => void (!res.isPublic && setNotice("Still not public: Google asks for sign-in to open this file.")))}
                        >
                          <RefreshCw size={14} />
                        </IconButton>
                        {detail.canEdit && (
                          <IconButton
                            label={`Remove ${name}`}
                            disabled={pending}
                            onClick={() => {
                              if (window.confirm(`Remove the link "${name}"? The file in Google Drive is not touched.`)) act(() => deleteLinkAction(l.id));
                            }}
                          >
                            <Trash2 size={14} />
                          </IconButton>
                        )}
                      </div>
                    </div>
                  );
                })}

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
                      <IconButton
                        label={`Delete ${a.name}`}
                        onClick={() => {
                          if (window.confirm(`Delete "${a.name}"?`)) act(() => deleteAttachmentAction(a.id));
                        }}
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    )}
                  </div>
                ))}
                {!detail.attachments.length && !detail.links.length && form !== "link" && (
                  <p className="text-[13px] text-faint">Nothing attached. Use "Attach file" to upload, or "Add Drive link" for a file in Google Drive.</p>
                )}
              </div>
            </section>

            {!isEpic && (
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

            <section>
              <SectionTitle help="Everything that has happened on this task: the discussion, time logged against it, and the log of changes.">Activity</SectionTitle>
              <div role="tablist" aria-label="Activity" className="mb-3 flex flex-wrap gap-1.5">
                {(
                  [
                    ["comments", `Comments (${detail.comments.length})`],
                    ["worklog", `Work log (${detail.workLogs.length})`],
                    ["history", `History (${detail.history.length})`],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={cn("rounded-full px-3 py-1.5 text-[12.5px] font-semibold", tab === k ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink")}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "comments" && (
                <div className="space-y-2.5">
                  <form
                    className="flex items-end gap-2"
                    key={detail.comments.length}
                    action={(data) => {
                      const body = String(data.get("body") ?? "");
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
                  {[...detail.comments].reverse().map((c) => (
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
                  {!detail.comments.length && <p className="text-[13px] text-faint">No comments yet.</p>}
                </div>
              )}

              {tab === "worklog" && (
                <div className="space-y-1.5">
                  {detail.workLogs.map((w) => (
                    <div key={w.id} className="flex items-center gap-2.5 rounded-2xl bg-surface px-3 py-2">
                      <Avatar name={w.user} size={24} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px]">
                          <span className="font-semibold">{w.user}</span> logged <span className="font-semibold tabular-nums">{fmtDuration(w.minutes)}</span>
                          <span className="text-faint"> · {fmtDateTime(w.at, timezone)}</span>
                        </p>
                        {w.note && <p className="break-words text-[12.5px] text-muted">{w.note}</p>}
                      </div>
                      {(w.mine || detail.canEdit) && (
                        <IconButton
                          label="Delete this work log entry"
                          disabled={pending}
                          onClick={() => {
                            if (window.confirm("Delete this work log entry?")) act(() => deleteWorkLogAction(w.id));
                          }}
                        >
                          <Trash2 size={14} />
                        </IconButton>
                      )}
                    </div>
                  ))}
                  {!detail.workLogs.length && <p className="text-[13px] text-faint">No time logged yet. Use "Log work" under Time tracking.</p>}
                </div>
              )}

              {tab === "history" && (
                <ul className="space-y-1.5 text-[12.5px] text-muted">
                  {detail.history.map((h) => (
                    <li key={h.id}>
                      <span className="font-semibold text-ink">{h.user}</span>{" "}
                      {h.field === "created"
                        ? "created this"
                        : h.field === "attachment"
                          ? `attached ${h.to}`
                          : h.field === "linked task"
                            ? `linked "${h.to}"`
                            : `changed ${h.field}${h.from ? ` from "${h.from}"` : ""} to "${h.to}"`}
                      <span className="text-faint"> · {fmtDateTime(h.at, timezone)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* ---------------- details column ---------------- */}
          <aside className="space-y-4 lg:sticky lg:top-0">
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                Status <InfoTip help="taskStatus" legends={[{ title: "Status groups", items: STATUS }]} label="About Status" />
              </div>
              {detail.statuses.length ? (
                <select className="field font-semibold" aria-label="Status" disabled={ro} value={t.workflowStatusId ?? ""} onChange={(e) => save({ workflowStatusId: e.target.value })}>
                  {detail.statuses.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select className="field font-semibold" aria-label="Status" disabled={ro} value={t.statusCategory} onChange={(e) => save({ statusCategory: e.target.value as "TODO" })}>
                  {entries(STATUS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!isEpic && t.statusCategory === "IN_PROGRESS" && (
              <div className={cn("flex items-center gap-2 rounded-3xl p-3.5", t.paused ? "tone-butter" : "tone-sky")}>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[12px] font-semibold opacity-80">
                    {t.paused ? "Paused" : "Timer running"} <InfoTip help="workTimer" label="About the timer" className="!text-current opacity-60 hover:opacity-100" />
                  </p>
                  <p className="font-display text-[20px] font-semibold tabular-nums" suppressHydrationWarning>
                    {fmtClock(t.workSeconds + (t.activeSince ? Math.max(0, Math.round((Date.now() - new Date(t.activeSince).getTime()) / 1000)) : 0))}
                  </p>
                </div>
                {detail.canEdit && (
                  <Button size="sm" disabled={pending} onClick={() => save({ paused: !t.paused })}>
                    {t.paused ? <Play size={13} /> : <Pause size={13} />} {t.paused ? "Resume" : "Pause"}
                  </Button>
                )}
              </div>
            )}
            {!isEpic && t.statusCategory !== "IN_PROGRESS" && t.workSeconds > 0 && (
              <p className="flex items-center gap-1.5 px-1 text-[12.5px] text-muted">
                <Clock size={13} aria-hidden /> Time taken: <b className="tabular-nums text-ink">{fmtClock(t.workSeconds)}</b>
                {t.pauseCount > 0 && <span>· paused {t.pauseCount}×</span>}
                <InfoTip help="workTimer" label="About time taken" />
              </p>
            )}

            <div className="space-y-2.5 rounded-3xl bg-surface p-4">
              <h2 className="text-[13px] font-semibold">Details</h2>
              <Row label={isEpic ? "Owner" : "Assignee"} help="taskAssignee">
                <select className="field" aria-label="Assignee" disabled={ro} value={t.assigneeId ?? ""} onChange={(e) => save({ assigneeId: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {options?.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="Reporter" help="taskReporter">
                <select className="field" aria-label="Reporter" disabled={ro} value={t.reporterId ?? ""} onChange={(e) => e.target.value && save({ reporterId: e.target.value })}>
                  {!options?.users.some((u) => u.id === t.reporterId) && <option value={t.reporterId ?? ""}>{t.reporterName ?? "Nobody"}</option>}
                  {options?.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="Priority" help="taskPriority" legends={[{ title: "Priorities", items: PRIORITY }]}>
                <select className="field" aria-label="Priority" disabled={ro} value={t.priority} onChange={(e) => save({ priority: e.target.value as "LOW" })}>
                  {entries(PRIORITY).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Row>
              {!isEpic && t.type !== "SUBTASK" && (
                <Row label="Type" help="taskType" legends={[{ title: "Task types", items: TASK_TYPE }]}>
                  <select className="field" aria-label="Type" disabled={ro} value={t.type} onChange={(e) => save({ type: e.target.value as "TASK" })}>
                    <option value="TASK">Task</option>
                    <option value="STORY">Story</option>
                    <option value="BUG">Bug</option>
                  </select>
                </Row>
              )}
              <Row label="Labels" help="taskLabels">
                <LabelEditor labels={t.labels} disabled={ro} onChange={(labels) => save({ labels })} />
              </Row>
              {t.statusCategory === "DONE" && (
                <Row label="Resolution" help="taskResolution" legends={[{ title: "Resolutions", items: RESOLUTION }]}>
                  <select className="field" aria-label="Resolution" disabled={ro} value={t.resolution ?? "DONE"} onChange={(e) => save({ resolution: e.target.value as "DONE" })}>
                    {entries(RESOLUTION).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Row>
              )}

              {!isEpic && t.type !== "SUBTASK" && (
                <>
                  <Row label="Project" help="taskProject">
                    <select
                      className="field"
                      aria-label="Project"
                      disabled={ro}
                      value={t.projectId ?? ""}
                      onChange={(e) => {
                        if (e.target.value) save({ projectId: e.target.value });
                      }}
                    >
                      {!t.projectId && <option value="">No project (standalone)</option>}
                      {options?.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.key} · {p.name}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Row label="Campaign" help="taskCampaign">
                    <select className="field" aria-label="Campaign" disabled={ro} value={t.epicId ?? ""} onChange={(e) => save({ epicId: e.target.value || null })}>
                      <option value="">No campaign</option>
                      {(t.projectId ? detail.epics : (options?.epics ?? [])).map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.title}
                        </option>
                      ))}
                    </select>
                  </Row>
                </>
              )}
              {t.projectId && !isEpic && (
                <>
                  <Row label="Sprint" help="taskSprint">
                    <select className="field" aria-label="Sprint" disabled={ro} value={t.sprintId ?? ""} onChange={(e) => save({ sprintId: e.target.value || null })}>
                      <option value="">Backlog</option>
                      {detail.sprints.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                          {s.state === "ACTIVE" ? " (active)" : ""}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Row label="Story points" help="storyPoints">
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      inputMode="decimal"
                      className="field"
                      aria-label="Story points"
                      disabled={ro}
                      key={`pts-${t.storyPoints}`}
                      defaultValue={t.storyPoints ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value === "" ? null : Number(e.target.value);
                        if (v !== t.storyPoints) save({ storyPoints: v });
                      }}
                    />
                  </Row>
                </>
              )}
              <Row label="Client brand" help="taskClient">
                <select className="field" aria-label="Client brand" disabled={ro} value={t.clientId ?? ""} onChange={(e) => save({ clientId: e.target.value || null })}>
                  <option value="">None / internal</option>
                  {options?.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Row>
              {!isEpic && (
                <Row label="Channel" help="taskChannel">
                  <select className="field" aria-label="Channel" disabled={ro} value={t.channelId ?? ""} onChange={(e) => save({ channelId: e.target.value || null })}>
                    <option value="">None</option>
                    {options?.channels.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Row>
              )}
              {!t.campaign && (
                <Row label="Start date" help="taskStart">
                  <input
                    type="date"
                    className="field"
                    aria-label="Start date"
                    disabled={ro}
                    key={`start-${t.startDate}`}
                    defaultValue={toDateInput(t.startDate)}
                    onBlur={(e) => {
                      if (e.target.value !== toDateInput(t.startDate)) save({ startDate: e.target.value || null });
                    }}
                  />
                </Row>
              )}
              {t.campaign && (
                <Row label="Start date" help="campaignDates">
                  <input
                    type="date"
                    className="field"
                    aria-label="Start date"
                    disabled={ro}
                    key={`cs-${t.campaign.startDate}`}
                    defaultValue={toDateInput(t.campaign.startDate)}
                    onBlur={(e) => {
                      if (e.target.value !== toDateInput(t.campaign!.startDate)) save({ campaign: { startDate: e.target.value || null } });
                    }}
                  />
                </Row>
              )}
              <Row label={t.isCampaign ? "End date" : "Due date"} help={t.isCampaign ? "campaignDates" : "taskDue"}>
                <input
                  type="date"
                  className="field"
                  aria-label={t.isCampaign ? "End date" : "Due date"}
                  disabled={ro}
                  key={`due-${t.dueDate}`}
                  defaultValue={toDateInput(t.dueDate)}
                  onBlur={(e) => {
                    const v = e.target.value || null;
                    if ((v ?? "") !== toDateInput(t.dueDate)) save({ dueDate: v, ...(t.isCampaign ? { campaign: { endDate: v } } : {}) });
                  }}
                />
              </Row>
              {t.campaign && (
                <>
                  <Row label="Promotion" help="promoType" legends={[{ title: "Promotion types", items: PROMO_TYPE }]}>
                    <select className="field" aria-label="Promotion type" disabled={ro} value={t.campaign.promoType} onChange={(e) => save({ campaign: { promoType: e.target.value as "DIGITAL" } })}>
                      {entries(PROMO_TYPE).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Row label="Campaign status" help="Where the campaign is in its life." legends={[{ title: "Campaign statuses", items: CAMPAIGN_STATUS }]}>
                    <select className="field" aria-label="Campaign status" disabled={ro} value={t.campaign.status} onChange={(e) => save({ campaign: { status: e.target.value as "ACTIVE" } })}>
                      {entries(CAMPAIGN_STATUS).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Row>
                  <Row label="Budget" help="budget">
                    <input
                      type="number"
                      min={0}
                      className="field"
                      aria-label="Budget"
                      disabled={ro}
                      key={`cb-${t.campaign.budget}`}
                      defaultValue={t.campaign.budget}
                      onBlur={(e) => {
                        if (Number(e.target.value) !== t.campaign!.budget) save({ campaign: { budget: Number(e.target.value || 0) } });
                      }}
                    />
                  </Row>
                </>
              )}
            </div>

            {!isEpic && (
              <div className="space-y-2.5 rounded-3xl bg-surface p-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
                  Time tracking <InfoTip help="timeTracking" label="About time tracking" />
                </h2>
                <Bar value={t.spentMinutes} max={Math.max(t.estimateMinutes ?? 0, t.spentMinutes)} tone={t.estimateMinutes && t.spentMinutes > t.estimateMinutes ? "rose" : "sky"} />
                <div className="flex justify-between text-[12px] tabular-nums text-muted">
                  <span>{fmtDuration(t.spentMinutes)} logged</span>
                  <span>
                    {!t.estimateMinutes
                      ? "No estimate"
                      : t.spentMinutes > t.estimateMinutes
                        ? `${fmtDuration(t.spentMinutes - t.estimateMinutes)} over`
                        : `${fmtDuration(t.estimateMinutes - t.spentMinutes)} remaining`}
                  </span>
                </div>
                <Row label="Estimate" help="taskEstimate">
                  <input
                    className="field"
                    aria-label="Original estimate"
                    disabled={ro}
                    placeholder="e.g. 4h, 2d"
                    key={`est-${t.estimateMinutes}`}
                    defaultValue={t.estimateMinutes ? fmtDuration(t.estimateMinutes) : ""}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v !== (t.estimateMinutes ? fmtDuration(t.estimateMinutes) : "")) save({ estimate: v || null });
                    }}
                  />
                </Row>
                {form === "work" ? (
                  <form
                    className="space-y-2"
                    action={(data) => {
                      const time = String(data.get("time") ?? "");
                      const note = String(data.get("note") ?? "");
                      act(() => logWorkAction(t.id, time, note), () => {
                        setForm(null);
                        setTab("worklog");
                      });
                    }}
                  >
                    <input name="time" required autoFocus className="field" maxLength={40} placeholder="Time spent, e.g. 1h 30m" aria-label="Time spent" />
                    <input name="note" className="field" maxLength={500} placeholder="What was done (optional)" aria-label="What was done" />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={pending}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setForm(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button size="sm" variant="soft" onClick={() => setForm("work")}>
                    <Clock size={14} /> Log work
                  </Button>
                )}
              </div>
            )}

            <div className="space-y-2.5 rounded-3xl bg-surface p-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
                Watchers ({detail.watchers.length}) <InfoTip help="watchers" label="About watchers" />
              </h2>
              {detail.watchers.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {detail.watchers.map((w) => (
                    <li key={w.id} className="inline-flex items-center gap-1.5 rounded-full bg-bg py-0.5 pl-0.5 pr-2.5 text-[12px] font-medium">
                      <Avatar name={w.name} size={20} /> {w.name}
                    </li>
                  ))}
                </ul>
              )}
              {detail.canEdit && (
                <select className="field" aria-label="Add a watcher" disabled={pending} value="" onChange={(e) => e.target.value && act(() => addWatcherAction(t.id, e.target.value))}>
                  <option value="">Add a watcher…</option>
                  {options?.users
                    .filter((u) => !detail.watchers.some((w) => w.id === u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
              )}
            </div>

            <dl className="space-y-1 px-1 text-[12px] text-faint">
              <div className="flex justify-between gap-3">
                <dt>Created</dt>
                <dd className="tabular-nums">{fmtDateTime(t.createdAt, timezone)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Updated</dt>
                <dd className="tabular-nums">{fmtDateTime(t.updatedAt, timezone)}</dd>
              </div>
              {t.completedAt && (
                <div className="flex justify-between gap-3">
                  <dt>Resolved</dt>
                  <dd className="tabular-nums">{fmtDateTime(t.completedAt, timezone)}</dd>
                </div>
              )}
            </dl>

            {detail.canDelete && (
              <Button
                size="sm"
                variant="danger"
                disabled={pending}
                onClick={() => {
                  const msg = isEpic ? "Delete this campaign? Its tasks are kept but lose the campaign." : "Delete this task and its subtasks? This cannot be undone.";
                  if (window.confirm(msg))
                    act(() => deleteTaskAction(t.id), () => {
                      onClose();
                      router.refresh();
                      return "stop";
                    });
                }}
              >
                <Trash2 size={13} /> Delete
              </Button>
            )}
          </aside>
        </div>
      )}
    </SidePanel>
  );
}
