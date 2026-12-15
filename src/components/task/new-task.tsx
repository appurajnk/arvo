"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createTaskAction, loadTaskOptions } from "@/app/actions/tasks";
import type { TaskOptions } from "@/lib/task-service";
import { CAMPAIGN_STATUS, PRIORITY, PROMO_TYPE, TASK_TYPE } from "@/lib/help";
import { Button, Field } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";

export type NewTaskDefaults = {
  /** "campaign" creates a campaign (an epic with dates and budget); "epic" a plain epic. */
  mode?: "task" | "campaign" | "epic";
  projectId?: string;
  epicId?: string;
  parentId?: string;
  sprintId?: string;
  clientId?: string;
  assigneeId?: string;
};

const pick = <T extends Record<string, { label: string }>>(o: T) => Object.entries(o).map(([k, v]) => [k, v.label] as const);

export function NewTaskDialog({ defaults, onClose, onCreated }: { defaults: NewTaskDefaults | null; onClose: () => void; onCreated: (id: string) => void }) {
  const [options, setOptions] = useState<TaskOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [projectId, setProjectId] = useState("");
  const [epicId, setEpicId] = useState("");
  const router = useRouter();
  const open = defaults !== null;
  const mode = defaults?.mode ?? "task";
  const isEpic = mode !== "task";

  useEffect(() => {
    if (!open) return;
    setError(null);
    setProjectId(defaults?.projectId ?? "");
    setEpicId(defaults?.epicId ?? "");
    loadTaskOptions().then(setOptions);
  }, [open, defaults]);

  const epics = options?.epics.filter((e) => !projectId || e.projectId === projectId) ?? [];
  const project = options?.projects.find((p) => p.id === projectId);

  function submit(form: FormData) {
    const get = (k: string) => String(form.get(k) ?? "");
    setError(null);
    start(async () => {
      const res = await createTaskAction({
        title: get("title"),
        description: get("description"),
        type: isEpic ? "EPIC" : ((get("type") || "TASK") as "TASK"),
        projectId: projectId || null,
        epicId: isEpic ? null : epicId || null,
        parentId: defaults?.parentId ?? null,
        sprintId: defaults?.sprintId ?? null,
        clientId: get("clientId") || null,
        assigneeId: get("assigneeId") || null,
        channelId: get("channelId") || null,
        dueDate: get("dueDate") || null,
        priority: (get("priority") || "MEDIUM") as "MEDIUM",
        storyPoints: get("storyPoints") === "" ? null : Number(get("storyPoints")),
        campaign:
          mode === "campaign"
            ? {
                promoType: get("promoType") as "DIGITAL",
                status: get("campaignStatus") as "PLANNED",
                budget: Number(get("budget") || 0),
                startDate: get("startDate") || null,
                endDate: get("dueDate") || null,
              }
            : null,
      });
      if (!res.ok) return setError(res.error);
      onClose();
      router.refresh();
      if (!defaults?.parentId) onCreated(res.data.id);
    });
  }

  const title = defaults?.parentId ? "New subtask" : mode === "campaign" ? "New campaign" : mode === "epic" ? "New epic" : "New task";
  const description =
    mode === "campaign"
      ? "A campaign lives inside a brand's project and groups the tasks needed to deliver it."
      : defaults?.parentId
        ? "A smaller step inside the task you have open."
        : "Assign a piece of work. Put it in a project to plan it in sprints, or leave the project empty for a quick assignment.";

  return (
    <Modal open={open} onOpenChange={(v) => !v && onClose()} title={title} description={description} wide>
      {!options ? (
        <p className="py-8 text-center text-muted">Loading…</p>
      ) : (
        <form action={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label={mode === "campaign" ? "Campaign name" : "Title"} required className="sm:col-span-2">
            <input name="title" className="field" required maxLength={200} autoFocus placeholder={mode === "campaign" ? "e.g. Diwali Store Launch" : "e.g. Instagram campaign creatives"} />
          </Field>

          {!defaults?.parentId && (
            <Field
              label="Project"
              required={isEpic}
              help={isEpic ? "projects" : "taskProject"}
              hint={!options.projects.length ? "No projects yet. Create one under Projects first." : isEpic ? "Campaigns and epics always belong to a project." : "Optional."}
            >
              <select
                className="field"
                value={projectId}
                required={isEpic}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setEpicId("");
                }}
              >
                <option value="">{isEpic ? "Choose a project" : "No project (quick assignment)"}</option>
                {options.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} · {p.name}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {!isEpic && !defaults?.parentId && (
            <>
              <Field label="Campaign" help="taskCampaign" hint={epics.length ? "Optional." : "No campaigns here yet."}>
                <select
                  className="field"
                  value={epicId}
                  onChange={(e) => {
                    setEpicId(e.target.value);
                    const epic = options.epics.find((x) => x.id === e.target.value);
                    if (epic) setProjectId(epic.projectId);
                  }}
                >
                  <option value="">No campaign</option>
                  {epics.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Type" help="taskType" legends={[{ title: "Task types", items: TASK_TYPE }]}>
                <select name="type" className="field" defaultValue="TASK">
                  <option value="TASK">Task</option>
                  <option value="STORY">Story</option>
                  <option value="BUG">Bug</option>
                </select>
              </Field>
            </>
          )}

          <Field label="Client brand" help="taskClient" hint={project?.clientId ? "Defaults to the project's brand." : undefined}>
            <select name="clientId" className="field" key={projectId} defaultValue={defaults?.clientId ?? project?.clientId ?? ""}>
              <option value="">{project?.clientId ? "Project's brand" : "None / internal"}</option>
              {options.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label={isEpic ? "Owner" : "Assign to"} help="taskAssignee">
            <select name="assigneeId" className="field" defaultValue={defaults?.assigneeId ?? ""}>
              <option value="">Unassigned</option>
              {options.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>

          {mode === "campaign" && (
            <>
              <Field label="Promotion type" help="promoType" legends={[{ title: "Promotion types", items: PROMO_TYPE }]}>
                <select name="promoType" className="field" defaultValue="DIGITAL">
                  {pick(PROMO_TYPE).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Campaign status" help="Where the campaign is in its life." legends={[{ title: "Campaign statuses", items: CAMPAIGN_STATUS }]}>
                <select name="campaignStatus" className="field" defaultValue="PLANNED">
                  {pick(CAMPAIGN_STATUS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Budget" help="budget">
                <input name="budget" type="number" min={0} step="1" inputMode="numeric" className="field" placeholder="0" />
              </Field>
              <Field label="Start date" help="campaignDates">
                <input name="startDate" type="date" className="field" />
              </Field>
            </>
          )}

          <Field label={mode === "campaign" ? "End date" : "Due date"} help={mode === "campaign" ? "campaignDates" : "taskDue"}>
            <input name="dueDate" type="date" className="field" />
          </Field>

          {!isEpic && (
            <>
              <Field label="Priority" help="taskPriority" legends={[{ title: "Priorities", items: PRIORITY }]}>
                <select name="priority" className="field" defaultValue="MEDIUM">
                  {pick(PRIORITY).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Channel" help="taskChannel">
                <select name="channelId" className="field" defaultValue="">
                  <option value="">None</option>
                  {options.channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              {(projectId || defaults?.parentId) && (
                <Field label="Story points" help="storyPoints" hint="Optional estimate, e.g. 1, 2, 3, 5, 8.">
                  <input name="storyPoints" type="number" min={0} step="0.5" inputMode="decimal" className="field" />
                </Field>
              )}
            </>
          )}

          <Field label={mode === "campaign" ? "Brief" : "Description / brief"} className="sm:col-span-2">
            <textarea name="description" rows={3} className="field" maxLength={10000} placeholder="What needs to be done, and any links or references." />
          </Field>

          {error && (
            <p role="alert" className="tone-rose rounded-2xl px-4 py-2 text-[13px] font-medium sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="soft" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating…" : "Create"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
