"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { parseDateInput, parseDuration } from "@/lib/format";
import { can, canOnTask, taskViewWhere } from "@/lib/permissions";
import { fetchDrivePreview, parseDriveUrl } from "@/lib/drive-link";
import { notify } from "@/lib/notify";
import { Forbidden, requireMember } from "@/lib/session";
import { deleteObject, presignUpload, storageConfigured } from "@/lib/storage";
import { addComment, createTask, deleteTask, getTaskDetail, getTaskOptions, mayEdit, moveTask, setApproval, updateTask, type TaskPatch } from "@/lib/task-service";
import type { Prisma } from "@prisma/client";

const id = z.string().min(1).max(40);
const optId = z.string().max(40).nullish().transform((v) => v || null);
const dateStr = z.string().max(10).nullish();

const campaignSchema = z.object({
  promoType: z.enum(["DIGITAL", "OFFLINE", "BOTH"]).optional(),
  status: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"]).optional(),
  budget: z.coerce.number().min(0).max(1e12).optional(),
  startDate: dateStr,
  endDate: dateStr,
});

const createSchema = z.object({
  title: z.string().trim().min(1, "A title is required.").max(200),
  description: z.string().max(10000).optional(),
  type: z.enum(["EPIC", "STORY", "TASK", "BUG", "SUBTASK"]).optional(),
  projectId: optId,
  clientId: optId,
  assigneeId: optId,
  channelId: optId,
  epicId: optId,
  parentId: optId,
  sprintId: optId,
  dueDate: dateStr,
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  storyPoints: z.coerce.number().min(0).max(1000).nullish(),
  campaign: campaignSchema.nullish(),
});

export type CreateTaskValues = z.input<typeof createSchema>;

export async function loadTaskDetail(taskId: string) {
  const ctx = await requireMember();
  return getTaskDetail(ctx, taskId);
}

export async function loadTaskOptions() {
  const ctx = await requireMember();
  return getTaskOptions(ctx);
}

export async function createTaskAction(values: CreateTaskValues) {
  return run(async () => {
    const ctx = await requireMember();
    const v = createSchema.parse(values);
    const task = await createTask(ctx, {
      ...v,
      dueDate: parseDateInput(v.dueDate),
      storyPoints: v.storyPoints ?? null,
      campaign: v.campaign
        ? { ...v.campaign, startDate: parseDateInput(v.campaign.startDate), endDate: parseDateInput(v.campaign.endDate) }
        : null,
    });
    return { id: task.id };
  });
}

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(10000).optional(),
  type: z.enum(["STORY", "TASK", "BUG"]).optional(),
  projectId: z.string().max(40).nullable().optional(),
  clientId: z.string().max(40).nullable().optional(),
  assigneeId: z.string().max(40).nullable().optional(),
  channelId: z.string().max(40).nullable().optional(),
  epicId: z.string().max(40).nullable().optional(),
  sprintId: z.string().max(40).nullable().optional(),
  workflowStatusId: z.string().max(40).optional(),
  statusCategory: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  dueDate: z.string().max(10).nullable().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  storyPoints: z.coerce.number().min(0).max(1000).nullable().optional(),
  reporterId: z.string().max(40).optional(),
  startDate: z.string().max(10).nullable().optional(),
  labels: z.array(z.string().max(60)).max(40).optional(),
  estimate: z.string().max(40).nullable().optional(),
  resolution: z.enum(["DONE", "WONT_DO", "DUPLICATE", "CANNOT_REPRODUCE"]).optional(),
  paused: z.boolean().optional(),
  campaign: campaignSchema.optional(),
});

export type TaskPatchValues = z.input<typeof patchSchema>;

const empty = (v: string | null | undefined) => (v === "" ? null : v);

export async function updateTaskAction(taskId: string, values: TaskPatchValues) {
  return run(async () => {
    const ctx = await requireMember();
    const v = patchSchema.parse(values);
    const patch: TaskPatch = {};
    if (v.title !== undefined) patch.title = v.title;
    if (v.description !== undefined) patch.description = v.description;
    if (v.type !== undefined) patch.type = v.type;
    if (v.priority !== undefined) patch.priority = v.priority;
    if (v.statusCategory !== undefined) patch.statusCategory = v.statusCategory;
    if (v.workflowStatusId !== undefined) patch.workflowStatusId = v.workflowStatusId;
    if (v.storyPoints !== undefined) patch.storyPoints = v.storyPoints;
    if (v.dueDate !== undefined) patch.dueDate = parseDateInput(v.dueDate);
    if (v.startDate !== undefined) patch.startDate = parseDateInput(v.startDate);
    if (v.labels !== undefined) patch.labels = v.labels;
    if (v.reporterId !== undefined) patch.reporterId = v.reporterId;
    if (v.resolution !== undefined) patch.resolution = v.resolution;
    if (v.paused !== undefined) patch.paused = v.paused;
    if (v.estimate !== undefined) {
      const minutes = v.estimate ? parseDuration(v.estimate) : null;
      if (v.estimate && minutes === null) throw new Forbidden("Write the estimate like 2h 30m, 1d or 1w.");
      patch.estimateMinutes = minutes || null;
    }
    for (const k of ["projectId", "clientId", "assigneeId", "channelId", "epicId", "sprintId"] as const) {
      if (v[k] !== undefined) patch[k] = empty(v[k]);
    }
    if (v.campaign) {
      patch.campaign = {
        ...(v.campaign.promoType ? { promoType: v.campaign.promoType } : {}),
        ...(v.campaign.status ? { status: v.campaign.status } : {}),
        ...(v.campaign.budget !== undefined ? { budget: v.campaign.budget } : {}),
        ...(v.campaign.startDate !== undefined ? { startDate: parseDateInput(v.campaign.startDate) } : {}),
        ...(v.campaign.endDate !== undefined ? { endDate: parseDateInput(v.campaign.endDate) } : {}),
      };
    }
    await updateTask(ctx, id.parse(taskId), patch);
    return null;
  });
}

const moveSchema = z.object({
  workflowStatusId: z.string().max(40).optional(),
  statusCategory: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  sprintId: z.string().max(40).nullable().optional(),
  beforeId: z.string().max(40).nullable().optional(),
  afterId: z.string().max(40).nullable().optional(),
});

export async function moveTaskAction(taskId: string, to: z.input<typeof moveSchema>) {
  return run(async () => {
    const ctx = await requireMember();
    await moveTask(ctx, id.parse(taskId), moveSchema.parse(to));
    return null;
  });
}

export async function deleteTaskAction(taskId: string) {
  return run(async () => {
    const ctx = await requireMember();
    await deleteTask(ctx, id.parse(taskId));
    return null;
  });
}

export async function approvalAction(taskId: string, action: "submit" | "approve" | "changes", note?: string) {
  return run(async () => {
    const ctx = await requireMember();
    await setApproval(ctx, id.parse(taskId), z.enum(["submit", "approve", "changes"]).parse(action), (note ?? "").slice(0, 2000));
    return null;
  });
}

export async function commentAction(taskId: string, body: string) {
  return run(async () => {
    const ctx = await requireMember();
    await addComment(ctx, id.parse(taskId), z.string().trim().min(1, "Write a comment first.").max(5000).parse(body));
    return null;
  });
}

async function editableTask(taskId: string) {
  const ctx = await requireMember();
  const task = await prisma.task.findFirst({ where: { id: taskId, organizationId: ctx.orgId } });
  if (!task || !(canOnTask(ctx.actor, "edit", task) || canOnTask(ctx.actor, "view", task))) throw new Forbidden();
  return { ctx, task };
}

/** Step 1 of an upload: returns a short-lived URL the browser sends the file to. */
export async function requestUploadAction(taskId: string, name: string, mime: string, size: number) {
  return run(async () => {
    const { ctx, task } = await editableTask(id.parse(taskId));
    if (!(await storageConfigured())) throw new Forbidden("File storage is not set up yet. Ask the platform admin to configure it.");
    if (size > 50 * 1024 * 1024) throw new Forbidden("Files can be up to 50 MB.");
    const safe = name.replace(/[^\w.\-]+/g, "_").slice(-120);
    const key = `org/${ctx.orgId}/tasks/${task.id}/${Date.now()}-${safe}`;
    const url = await presignUpload(key, mime || "application/octet-stream");
    return { url: url!, key };
  });
}

/** Step 2: records the file after the browser has uploaded it. */
export async function confirmUploadAction(taskId: string, key: string, name: string, mime: string, size: number) {
  return run(async () => {
    const { ctx, task } = await editableTask(id.parse(taskId));
    if (!key.startsWith(`org/${ctx.orgId}/tasks/${task.id}/`)) throw new Forbidden();
    await prisma.attachment.create({
      data: { taskId: task.id, name: name.slice(0, 200), mime: (mime || "application/octet-stream").slice(0, 120), size: Math.round(size), storageKey: key, uploadedById: ctx.user.id },
    });
    await prisma.taskHistory.create({ data: { taskId: task.id, userId: ctx.user.id, field: "attachment", toValue: name.slice(0, 200) } });
    return null;
  });
}

export async function deleteAttachmentAction(attachmentId: string) {
  return run(async () => {
    const ctx = await requireMember();
    const a = await prisma.attachment.findFirst({ where: { id: attachmentId, task: { organizationId: ctx.orgId } }, include: { task: true } });
    if (!a) return null;
    if (!(canOnTask(ctx.actor, "edit", a.task) || a.uploadedById === ctx.user.id)) throw new Forbidden();
    await deleteObject(a.storageKey).catch(() => undefined);
    await prisma.attachment.delete({ where: { id: a.id } });
    return null;
  });
}

/** A task the member may change (stricter than the upload check: viewing is not enough). */
async function ownedTask(taskId: string) {
  const ctx = await requireMember();
  const task = await prisma.task.findFirst({ where: { id: taskId, organizationId: ctx.orgId } });
  if (!task || !mayEdit(ctx, task)) throw new Forbidden("You can only change tasks your role allows.");
  return { ctx, task };
}

/* ---------- Google Drive links ---------- */

export async function addLinkAction(taskId: string, url: string) {
  return run(async () => {
    const { ctx, task } = await editableTask(id.parse(taskId));
    const ref = parseDriveUrl(z.string().max(2000).parse(url));
    if (!ref) throw new Forbidden("Paste a Google Drive, Docs, Sheets or Slides link (it starts with https://drive.google.com or https://docs.google.com).");
    if ((await prisma.taskLink.count({ where: { taskId: task.id } })) >= 50) throw new Forbidden("A task can hold up to 50 links.");
    const preview = await fetchDrivePreview(ref);
    await prisma.taskLink.create({ data: { taskId: task.id, url: ref.url, kind: ref.kind, ...preview, addedById: ctx.user.id } });
    await prisma.taskHistory.create({ data: { taskId: task.id, userId: ctx.user.id, field: "attachment", toValue: preview.title || "a Google Drive link" } });
    return { isPublic: preview.isPublic };
  });
}

/** Checks the link again, for when sharing was changed after it was added. */
export async function refreshLinkAction(linkId: string) {
  return run(async () => {
    const ctx = await requireMember();
    const link = await prisma.taskLink.findFirst({ where: { id: id.parse(linkId), task: { organizationId: ctx.orgId } }, include: { task: true } });
    if (!link || !(canOnTask(ctx.actor, "view", link.task) || mayEdit(ctx, link.task))) throw new Forbidden();
    const ref = parseDriveUrl(link.url);
    if (!ref) throw new Forbidden("That link is no longer valid.");
    const preview = await fetchDrivePreview(ref);
    await prisma.taskLink.update({ where: { id: link.id }, data: { ...preview, checkedAt: new Date() } });
    return { isPublic: preview.isPublic };
  });
}

export async function deleteLinkAction(linkId: string) {
  return run(async () => {
    const ctx = await requireMember();
    const link = await prisma.taskLink.findFirst({ where: { id: id.parse(linkId), task: { organizationId: ctx.orgId } }, include: { task: true } });
    if (!link) return null;
    if (!(mayEdit(ctx, link.task) || link.addedById === ctx.user.id)) throw new Forbidden();
    await prisma.taskLink.delete({ where: { id: link.id } });
    return null;
  });
}

/* ---------- Linked tasks ---------- */

/** Finds tasks to link to, by title or key (for example FM-12), among those the member can see. */
export async function searchTasksAction(query: string, excludeId: string) {
  const ctx = await requireMember();
  const q = z.string().trim().max(100).parse(query);
  const scope = taskViewWhere(ctx.actor);
  if (!scope || q.length < 2) return [];
  const key = q.match(/^([a-z]{2,6})-(\d+)$/i);
  const rows = await prisma.task.findMany({
    where: {
      AND: [
        { organizationId: ctx.orgId, id: { not: excludeId } },
        scope as Prisma.TaskWhereInput,
        key ? { number: Number(key[2]), project: { key: key[1]!.toUpperCase() } } : { title: { contains: q, mode: "insensitive" } },
      ],
    },
    select: { id: true, title: true, number: true, type: true, project: { select: { key: true } } },
    orderBy: { updatedAt: "desc" },
    take: 8,
  });
  return rows.map((r) => ({ id: r.id, title: r.title, type: r.type, key: r.project && r.number ? `${r.project.key}-${r.number}` : "" }));
}

const relationKind = z.enum(["blocks", "blockedBy", "relates", "duplicates", "duplicatedBy"]);

export async function addRelationAction(taskId: string, kind: z.infer<typeof relationKind>, otherId: string) {
  return run(async () => {
    const { ctx, task } = await ownedTask(id.parse(taskId));
    const k = relationKind.parse(kind);
    const other = await prisma.task.findFirst({ where: { id: id.parse(otherId), organizationId: ctx.orgId } });
    if (!other || other.id === task.id) throw new Forbidden("Choose a different task to link to.");
    if (!(canOnTask(ctx.actor, "view", other) || (other.type === "EPIC" && can(ctx.perms, "campaigns", "view")))) throw new Forbidden();
    const type = k === "relates" ? "RELATES" : k === "blocks" || k === "blockedBy" ? "BLOCKS" : "DUPLICATES";
    const reversed = k === "blockedBy" || k === "duplicatedBy";
    const [fromId, toId] = reversed ? [other.id, task.id] : [task.id, other.id];
    const exists = await prisma.taskRelation.findFirst({
      where: { type, OR: [{ fromId, toId }, ...(type === "RELATES" ? [{ fromId: toId, toId: fromId }] : [])] },
    });
    if (exists) throw new Forbidden("These two tasks are already linked that way.");
    await prisma.taskRelation.create({ data: { fromId, toId, type } });
    await prisma.taskHistory.create({ data: { taskId: task.id, userId: ctx.user.id, field: "linked task", toValue: other.title } });
    return null;
  });
}

export async function deleteRelationAction(taskId: string, relationId: string) {
  return run(async () => {
    const { task } = await ownedTask(id.parse(taskId));
    await prisma.taskRelation.deleteMany({ where: { id: id.parse(relationId), OR: [{ fromId: task.id }, { toId: task.id }] } });
    return null;
  });
}

/* ---------- Watchers ---------- */

export async function watchAction(taskId: string, watch: boolean) {
  return run(async () => {
    const { ctx, task } = await editableTask(id.parse(taskId));
    if (watch) {
      await prisma.taskWatcher.upsert({ where: { taskId_userId: { taskId: task.id, userId: ctx.user.id } }, create: { taskId: task.id, userId: ctx.user.id }, update: {} });
    } else {
      await prisma.taskWatcher.deleteMany({ where: { taskId: task.id, userId: ctx.user.id } });
    }
    return null;
  });
}

/** Adds someone else as a watcher. Needs edit rights on the task. */
export async function addWatcherAction(taskId: string, userId: string) {
  return run(async () => {
    const { ctx, task } = await ownedTask(id.parse(taskId));
    const user = await prisma.user.findFirst({ where: { id: id.parse(userId), active: true, memberships: { some: { organizationId: ctx.orgId } } } });
    if (!user) throw new Forbidden("That person is not in this agency.");
    await prisma.taskWatcher.upsert({ where: { taskId_userId: { taskId: task.id, userId: user.id } }, create: { taskId: task.id, userId: user.id }, update: {} });
    await notify([user.id], { title: `You are watching: ${task.title}`, body: `${ctx.user.name} added you as a watcher.`, link: `/tasks?open=${task.id}`, orgId: ctx.orgId }, ctx.user.id);
    return null;
  });
}

/* ---------- Time tracking ---------- */

export async function logWorkAction(taskId: string, time: string, note: string) {
  return run(async () => {
    const { ctx, task } = await editableTask(id.parse(taskId));
    const minutes = parseDuration(z.string().max(40).parse(time));
    if (!minutes || minutes <= 0) throw new Forbidden("Write the time spent like 2h 30m, 45m or 1d.");
    if (minutes > 60 * 24 * 60) throw new Forbidden("That is too much time for one entry.");
    await prisma.workLog.create({ data: { taskId: task.id, userId: ctx.user.id, minutes, note: z.string().max(500).parse(note ?? "").trim() } });
    return null;
  });
}

export async function deleteWorkLogAction(logId: string) {
  return run(async () => {
    const ctx = await requireMember();
    const log = await prisma.workLog.findFirst({ where: { id: id.parse(logId), task: { organizationId: ctx.orgId } }, include: { task: true } });
    if (!log) return null;
    if (!(log.userId === ctx.user.id || mayEdit(ctx, log.task))) throw new Forbidden();
    await prisma.workLog.delete({ where: { id: log.id } });
    return null;
  });
}
