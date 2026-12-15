"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { parseDateInput } from "@/lib/format";
import { canOnTask } from "@/lib/permissions";
import { Forbidden, requireMember } from "@/lib/session";
import { deleteObject, presignUpload, storageConfigured } from "@/lib/storage";
import { addComment, createTask, deleteTask, getTaskDetail, getTaskOptions, moveTask, setApproval, updateTask, type TaskPatch } from "@/lib/task-service";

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
