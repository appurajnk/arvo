"use client";

import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addProjectMemberAction,
  addStatusAction,
  deleteProjectAction,
  deleteStatusAction,
  moveStatusAction,
  removeProjectMemberAction,
  setProjectArchivedAction,
  updateProjectAction,
  updateStatusAction,
} from "@/app/actions/projects";
import { Avatar, Badge, Button, Card, Field, SectionTitle } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { STATUS } from "@/lib/help";
import { ErrorNote, useAct } from "./use-act";

type Option = { id: string; name: string };
type ProjectInfo = { id: string; key: string; name: string; description: string; clientId: string | null; leadId: string | null; archived: boolean };
type StatusRow = { id: string; name: string; category: "TODO" | "IN_PROGRESS" | "DONE"; taskCount: number };

const CATEGORIES = Object.entries(STATUS).map(([value, v]) => ({ value, label: v.label }));
const STATUS_LEGEND = [{ title: "Column groups", items: STATUS }];

/* ---------- details ---------- */

export function DetailsCard({ project, users, clients, canEdit }: { project: ProjectInfo; users: Option[]; clients: Option[]; canEdit: boolean }) {
  const { pending, error, act } = useAct();
  const [saved, setSaved] = useState(false);

  function submit(form: FormData) {
    setSaved(false);
    act(
      () =>
        updateProjectAction(project.id, {
          name: String(form.get("name") ?? ""),
          description: String(form.get("description") ?? ""),
          clientId: String(form.get("clientId") ?? "") || null,
          leadId: String(form.get("leadId") ?? "") || null,
        }),
      () => setSaved(true),
    );
  }

  return (
    <Card>
      <SectionTitle help="The project's name, description, client brand and lead.">Details</SectionTitle>
      <form action={submit}>
        <fieldset disabled={!canEdit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <Field label="Project name" required>
              <input name="name" className="field" required maxLength={80} defaultValue={project.name} />
            </Field>
            <Field label="Key" help="projectKey" hint="Cannot be changed after creation.">
              <input className="field" value={project.key} readOnly disabled aria-readonly />
            </Field>
          </div>
          <Field label="Description" hint="Optional. What this project is for.">
            <textarea name="description" className="field min-h-[72px]" maxLength={2000} defaultValue={project.description} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Client brand" help="The brand this project is for. Choose Internal for the agency's own work. New tasks in the project take this brand by default.">
              <select name="clientId" className="field" defaultValue={project.clientId ?? ""}>
                <option value="">Internal (no client)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Project lead" help="projectLead" hint="A new lead is added as a member automatically.">
              <select name="leadId" className="field" defaultValue={project.leadId ?? ""}>
                <option value="">No lead</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <ErrorNote>{error}</ErrorNote>
          {canEdit && (
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Save details"}
              </Button>
              {saved && !pending && !error && (
                <span role="status" className="text-[12.5px] font-medium text-[var(--mint-ink)]">
                  Saved.
                </span>
              )}
            </div>
          )}
        </fieldset>
      </form>
    </Card>
  );
}

/* ---------- members ---------- */

export function MembersCard({ projectId, leadId, members, users, canEdit }: { projectId: string; leadId: string | null; members: Option[]; users: Option[]; canEdit: boolean }) {
  const { pending, error, act } = useAct();
  const [pick, setPick] = useState("");
  const candidates = users.filter((u) => !members.some((m) => m.id === u.id));

  return (
    <Card>
      <SectionTitle help="projectMembers">Members ({members.length})</SectionTitle>
      {members.length ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {members.map((m) => {
            const isLead = m.id === leadId;
            return (
              <li key={m.id} className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-bg px-3 py-1.5">
                <Avatar name={m.name} size={26} />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{m.name}</span>
                {isLead ? (
                  <Badge tone="lilac">Lead</Badge>
                ) : (
                  canEdit && (
                    <button
                      type="button"
                      disabled={pending}
                      aria-label={`Remove ${m.name} from this project`}
                      title="Remove from project"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink disabled:opacity-50"
                      onClick={() => act(() => removeProjectMemberAction(projectId, m.id))}
                    >
                      <X size={15} aria-hidden />
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl bg-bg px-4 py-4 text-[13px] text-muted">No members yet. Members are the people who work on this project; add the first one below.</p>
      )}
      {canEdit && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="Add a member" className="min-w-[200px] flex-1 sm:max-w-xs" hint={candidates.length ? "The lead cannot be removed; change the lead under Details first." : "Everyone active in the agency is already a member."}>
            <select className="field" value={pick} onChange={(e) => setPick(e.target.value)} disabled={!candidates.length}>
              <option value="">Choose a person…</option>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Button variant="primary" disabled={!pick || pending} className="mb-[22px]" onClick={() => act(() => addProjectMemberAction(projectId, pick), () => setPick(""))}>
            <Plus size={16} aria-hidden /> Add
          </Button>
        </div>
      )}
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Card>
  );
}

/* ---------- workflow columns ---------- */

export function WorkflowCard({ projectId, statuses, canEdit }: { projectId: string; statuses: StatusRow[]; canEdit: boolean }) {
  const { pending, error, act } = useAct();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("IN_PROGRESS");

  return (
    <Card>
      <SectionTitle help="workflow" legends={STATUS_LEGEND}>
        Workflow columns
      </SectionTitle>
      <p className="-mt-1 mb-3 max-w-2xl text-[12.5px] text-muted">
        These are the columns of this project&apos;s board, left to right. A column can be deleted only when no task is in it, and the project always keeps at least one “To do” and one “Done” column.
      </p>
      <ol className="space-y-1.5">
        {statuses.map((s, i) => (
          <StatusItem key={s.id} status={s} first={i === 0} last={i === statuses.length - 1} canEdit={canEdit} busy={pending} act={act} />
        ))}
      </ol>
      {!statuses.length && <p className="rounded-2xl bg-bg px-4 py-4 text-[13px] text-muted">No columns yet. Add a “To do”, an “In progress” and a “Done” column so tasks can move across the board.</p>}

      {canEdit && (
        <form
          className="mt-5 grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-start"
          onSubmit={(e) => {
            e.preventDefault();
            act(
              () => addStatusAction(projectId, { name, category }),
              () => setName(""),
            );
          }}
        >
          <Field label="New column name" hint="For example: In review, Client feedback.">
            <input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Group" help="columnCategory" legends={STATUS_LEGEND}>
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" disabled={pending || !name.trim()} className="sm:mt-[26px]">
            <Plus size={16} aria-hidden /> Add column
          </Button>
        </form>
      )}
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Card>
  );
}

function StatusItem({
  status,
  first,
  last,
  canEdit,
  busy,
  act,
}: {
  status: StatusRow;
  first: boolean;
  last: boolean;
  canEdit: boolean;
  busy: boolean;
  act: ReturnType<typeof useAct>["act"];
}) {
  const [name, setName] = useState(status.name);
  useEffect(() => setName(status.name), [status.name]);
  const dirty = name.trim() !== status.name && name.trim() !== "";
  const tone = STATUS[status.category]!.tone;
  const iconButton = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent";

  const save = () => dirty && act(() => updateStatusAction(status.id, { name }));

  return (
    <li className="flex flex-wrap items-center gap-2 rounded-2xl bg-bg px-2.5 py-2">
      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", `dot-${tone}`)} aria-hidden />
      {canEdit ? (
        <>
          <label className="min-w-[140px] flex-1">
            <span className="sr-only">Column name</span>
            <input
              className="field !py-1.5"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  save();
                }
                if (e.key === "Escape") setName(status.name);
              }}
            />
          </label>
          {dirty && (
            <Button size="sm" disabled={busy} onClick={save}>
              Save name
            </Button>
          )}
          <label>
            <span className="sr-only">Group for column {status.name}</span>
            <select
              className="field !w-auto !py-1.5 text-[13px]"
              value={status.category}
              disabled={busy}
              onChange={(e) => act(() => updateStatusAction(status.id, { category: e.target.value }))}
              title="Changing the group also updates the status of every task in this column"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{status.name}</span>
          <Badge tone={tone}>{STATUS[status.category]!.label}</Badge>
        </>
      )}
      <span className="w-[62px] shrink-0 text-right text-[12px] tabular-nums text-faint">
        {status.taskCount} task{status.taskCount === 1 ? "" : "s"}
      </span>
      {canEdit && (
        <span className="flex items-center">
          <button type="button" className={iconButton} disabled={busy || first} aria-label={`Move ${status.name} earlier`} title="Move earlier (left on the board)" onClick={() => act(() => moveStatusAction(status.id, "up"))}>
            <ArrowUp size={15} aria-hidden />
          </button>
          <button type="button" className={iconButton} disabled={busy || last} aria-label={`Move ${status.name} later`} title="Move later (right on the board)" onClick={() => act(() => moveStatusAction(status.id, "down"))}>
            <ArrowDown size={15} aria-hidden />
          </button>
          <button
            type="button"
            className={iconButton}
            disabled={busy || status.taskCount > 0}
            aria-label={`Delete column ${status.name}`}
            title={status.taskCount > 0 ? "Move its tasks to another column before deleting" : "Delete column"}
            onClick={() => act(() => deleteStatusAction(status.id))}
          >
            <Trash2 size={15} aria-hidden />
          </button>
        </span>
      )}
    </li>
  );
}

/* ---------- archive and delete ---------- */

export function DangerCard({ project, canEdit, canDelete }: { project: ProjectInfo; canEdit: boolean; canDelete: boolean }) {
  const archive = useAct();
  const del = useAct();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const router = useRouter();
  if (!canEdit && !canDelete) return null;
  const matches = typed.trim().toUpperCase() === project.key;

  return (
    <Card>
      <SectionTitle help="Archive a project when its work is finished: it is kept for reference but no longer offered when creating tasks. Deleting removes the project and all of its tasks for good.">
        Archive or delete
      </SectionTitle>
      <div className="space-y-3">
        {canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3">
            <div className="min-w-0 max-w-xl">
              <p className="text-[13.5px] font-semibold">{project.archived ? "This project is archived" : "Archive this project"}</p>
              <p className="text-[12.5px] text-muted">
                {project.archived
                  ? "It is hidden from the project choices in task forms. Its tasks and history are still here. Restore it to continue working."
                  : "Hides the project from task forms. Nothing is deleted, and you can restore it at any time."}
              </p>
            </div>
            <Button variant="soft" disabled={archive.pending} onClick={() => archive.act(() => setProjectArchivedAction(project.id, !project.archived))}>
              {archive.pending ? "Saving…" : project.archived ? "Restore project" : "Archive project"}
            </Button>
          </div>
        )}
        <ErrorNote>{archive.error}</ErrorNote>
        {canDelete && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3">
            <div className="min-w-0 max-w-xl">
              <p className="text-[13.5px] font-semibold">Delete this project</p>
              <p className="text-[12.5px] text-muted">Permanently removes the project with its sprints, columns, campaigns and every task in it. This cannot be undone.</p>
            </div>
            <Button
              variant="danger"
              onClick={() => {
                setTyped("");
                del.setError(null);
                setOpen(true);
              }}
            >
              Delete project
            </Button>
          </div>
        )}
      </div>

      <Modal open={open} onOpenChange={setOpen} title={`Delete ${project.name}?`} description="Every task, campaign, sprint and comment in this project will be deleted for good.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            del.act(
              () => deleteProjectAction(project.id, typed),
              () => router.push("/projects"),
            );
          }}
        >
          <Field label={`Type ${project.key} to confirm`} required hint="This is the project key. It guards against deleting the wrong project.">
            <input className="field uppercase" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} autoFocus />
          </Field>
          <ErrorNote>{del.error}</ErrorNote>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={!matches || del.pending}>
              {del.pending ? "Deleting…" : "Delete project and its tasks"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
