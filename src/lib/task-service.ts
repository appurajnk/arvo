import type { ApprovalStatus, Prisma, Priority, StatusCategory, TaskType, PromoType, CampaignStatus } from "@prisma/client";
import { prisma } from "./db";
import { can, canOnProject, canOnTask, taskViewWhere } from "./permissions";
import { Forbidden, type MemberContext } from "./session";
import { notify, usersWithPermission } from "./notify";
import { APPROVAL, PRIORITY, RESOLUTION, STATUS } from "./help";
import { rankBetween } from "./sprint-math";
import { fmtDuration, taskKey } from "./format";
import { assertCanPause, assertCanStart, closeEntry, openEntry } from "./work-tracking";

export type CampaignInput = {
  promoType?: PromoType;
  startDate?: Date | null;
  endDate?: Date | null;
  budget?: number;
  status?: CampaignStatus;
};

export type TaskInput = {
  title: string;
  description?: string;
  type?: TaskType;
  projectId?: string | null;
  clientId?: string | null;
  assigneeId?: string | null;
  channelId?: string | null;
  reporterId?: string | null;
  startDate?: Date | null;
  dueDate?: Date | null;
  labels?: string[];
  estimateMinutes?: number | null;
  resolution?: string | null;
  priority?: Priority;
  statusCategory?: StatusCategory;
  workflowStatusId?: string | null;
  epicId?: string | null;
  parentId?: string | null;
  sprintId?: string | null;
  storyPoints?: number | null;
  campaign?: CampaignInput | null;
};

export const taskInclude = {
  project: { select: { id: true, key: true, name: true } },
  client: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true, image: true } },
  channel: { select: { id: true, name: true, kind: true } },
  workflowStatus: { select: { id: true, name: true, category: true } },
  epic: { select: { id: true, title: true, campaign: { select: { taskId: true } } } },
  sprint: { select: { id: true, name: true, state: true } },
  campaign: true,
  _count: { select: { subtasks: true, comments: true, attachments: true } },
} satisfies Prisma.TaskInclude;

export type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

/** Plain, serialisable shape handed to client components. */
export type TaskView = ReturnType<typeof toTaskView>;

export function toTaskView(t: TaskRow) {
  return {
    id: t.id,
    key: taskKey(t.project?.key, t.number),
    type: t.type,
    title: t.title,
    projectId: t.projectId,
    projectKey: t.project?.key ?? null,
    projectName: t.project?.name ?? null,
    clientId: t.clientId,
    clientName: t.client?.name ?? null,
    assigneeId: t.assigneeId,
    assigneeName: t.assignee?.name ?? null,
    channelName: t.channel?.name ?? null,
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    priority: t.priority,
    statusCategory: t.statusCategory,
    workflowStatusId: t.workflowStatusId,
    statusName: t.workflowStatus?.name ?? STATUS[t.statusCategory].label,
    approvalStatus: t.approvalStatus,
    epicId: t.epicId,
    epicTitle: t.epic?.title ?? null,
    parentId: t.parentId,
    sprintId: t.sprintId,
    sprintName: t.sprint?.name ?? null,
    storyPoints: t.storyPoints,
    rank: t.rank,
    paused: Boolean(t.pausedAt) && t.statusCategory === "IN_PROGRESS",
    startedAt: t.startedAt ? t.startedAt.toISOString() : null,
    activeSince: t.activeSince ? t.activeSince.toISOString() : null,
    workSeconds: t.workSeconds,
    isCampaign: Boolean(t.campaign),
    subtaskCount: t._count.subtasks,
    commentCount: t._count.comments,
    attachmentCount: t._count.attachments,
  };
}

/** Tidies labels: no spaces, no duplicates, at most 20. */
export function cleanLabels(labels: string[]): string[] {
  const out: string[] = [];
  for (const raw of labels) {
    const l = raw.trim().replace(/\s+/g, "-").replace(/,/g, "").slice(0, 30);
    if (l && !out.some((x) => x.toLowerCase() === l.toLowerCase())) out.push(l);
  }
  return out.slice(0, 20);
}

async function watcherIds(taskId: string): Promise<string[]> {
  const rows = await prisma.taskWatcher.findMany({ where: { taskId }, select: { userId: true } });
  return rows.map((r) => r.userId);
}

/** Lists tasks the member may view, with extra filters. */
export async function listTasks(ctx: MemberContext, where: Prisma.TaskWhereInput = {}, orderBy: Prisma.TaskOrderByWithRelationInput[] = [{ rank: "asc" }]) {
  const scope = taskViewWhere(ctx.actor);
  if (!scope) return [];
  const rows = await prisma.task.findMany({
    where: { AND: [{ organizationId: ctx.orgId }, scope as Prisma.TaskWhereInput, where] },
    include: taskInclude,
    orderBy,
    take: 2000,
  });
  return rows.map(toTaskView);
}

async function loadTask(ctx: MemberContext, id: string) {
  const task = await prisma.task.findFirst({ where: { id, organizationId: ctx.orgId }, include: { campaign: true, project: true } });
  if (!task) throw new Forbidden("That task no longer exists.");
  return task;
}

export function mayEdit(ctx: MemberContext, task: { assigneeId: string | null; reporterId: string | null; projectId: string | null; type: TaskType }) {
  if (canOnTask(ctx.actor, "edit", task)) return true;
  return task.type === "EPIC" && can(ctx.perms, "campaigns", "edit");
}

async function firstStatus(projectId: string, category: StatusCategory) {
  const statuses = await prisma.workflowStatus.findMany({ where: { projectId }, orderBy: { order: "asc" } });
  return statuses.find((s) => s.category === category) ?? statuses[0] ?? null;
}

async function nextNumber(tx: Prisma.TransactionClient, projectId: string): Promise<number> {
  const p = await tx.project.update({ where: { id: projectId }, data: { nextNumber: { increment: 1 } }, select: { nextNumber: true } });
  return p.nextNumber - 1;
}

async function assertProject(ctx: MemberContext, projectId: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, organizationId: ctx.orgId } });
  if (!project || !canOnProject(ctx.actor, "view", project)) throw new Forbidden("You cannot add work to that project.");
  return project;
}

export async function createTask(ctx: MemberContext, input: TaskInput) {
  const isCampaign = Boolean(input.campaign);
  let type: TaskType = isCampaign ? "EPIC" : (input.type ?? "TASK");
  if (type === "EPIC" ? !(can(ctx.perms, "campaigns", "create") || can(ctx.perms, "tasks", "create")) : !can(ctx.perms, "tasks", "create")) {
    throw new Forbidden();
  }
  const title = input.title.trim();
  if (!title) throw new Forbidden("A title is required.");

  let projectId = input.projectId ?? null;
  let epicId = input.epicId ?? null;
  let parentId = input.parentId ?? null;
  let clientId = input.clientId ?? null;

  if (parentId) {
    const parent = await loadTask(ctx, parentId);
    projectId = parent.projectId;
    epicId = parent.epicId;
    clientId = clientId ?? parent.clientId;
    type = "SUBTASK";
  } else if (type === "SUBTASK") {
    type = "TASK";
  }
  if (epicId && type !== "EPIC") {
    const epic = await prisma.task.findFirst({ where: { id: epicId, organizationId: ctx.orgId, type: "EPIC" } });
    if (!epic) throw new Forbidden("That campaign no longer exists.");
    projectId = epic.projectId;
    clientId = clientId ?? epic.clientId;
  } else {
    epicId = null;
  }
  if (type === "EPIC" && !projectId) throw new Forbidden("A campaign or epic must belong to a project.");

  const project = projectId ? await assertProject(ctx, projectId) : null;
  if (project && !clientId) clientId = project.clientId;

  let sprintId = input.sprintId ?? null;
  if (sprintId) {
    const sprint = await prisma.sprint.findFirst({ where: { id: sprintId, projectId: projectId ?? "-" } });
    if (!sprint || sprint.state === "COMPLETED" || type === "EPIC") sprintId = null;
  }

  let statusCategory: StatusCategory = input.statusCategory ?? "TODO";
  let workflowStatusId: string | null = null;
  if (projectId) {
    const picked = input.workflowStatusId
      ? await prisma.workflowStatus.findFirst({ where: { id: input.workflowStatusId, projectId } })
      : await firstStatus(projectId, statusCategory);
    if (picked) {
      workflowStatusId = picked.id;
      statusCategory = picked.category;
    }
  }

  const startsActive = statusCategory === "IN_PROGRESS" && type !== "EPIC";
  if (startsActive && input.assigneeId) await assertCanStart(prisma, { orgId: ctx.orgId, userId: input.assigneeId, actingUserId: ctx.user.id });

  const task = await prisma.$transaction(async (tx) => {
    const number = projectId ? await nextNumber(tx, projectId) : null;
    const created = await tx.task.create({
      data: {
        organizationId: ctx.orgId,
        projectId,
        number,
        type,
        title,
        description: input.description ?? "",
        clientId,
        assigneeId: input.assigneeId ?? null,
        reporterId: ctx.user.id,
        channelId: input.channelId ?? null,
        startDate: input.startDate ?? null,
        dueDate: input.dueDate ?? null,
        labels: cleanLabels(input.labels ?? []),
        estimateMinutes: input.estimateMinutes ?? null,
        resolution: statusCategory === "DONE" ? "DONE" : null,
        priority: input.priority ?? "MEDIUM",
        statusCategory,
        workflowStatusId,
        epicId,
        parentId,
        sprintId,
        storyPoints: input.storyPoints ?? null,
        rank: Date.now(),
        completedAt: statusCategory === "DONE" ? new Date() : null,
        campaign: isCampaign
          ? {
              create: {
                promoType: input.campaign!.promoType ?? "DIGITAL",
                startDate: input.campaign!.startDate ?? null,
                endDate: input.campaign!.endDate ?? null,
                budget: input.campaign!.budget ?? 0,
                status: input.campaign!.status ?? "PLANNED",
              },
            }
          : undefined,
        history: { create: { userId: ctx.user.id, field: "created", toValue: title } },
      },
    });
    if (!startsActive) return created;
    return tx.task.update({ where: { id: created.id }, data: await openEntry(tx, created.id, created.assigneeId, new Date(), null) });
  });

  await notify(
    [task.assigneeId],
    { kind: "assigned", title: `Assigned to you: ${title}`, body: `${ctx.user.name} assigned you a task.`, link: `/tasks?open=${task.id}`, orgId: ctx.orgId },
    ctx.user.id,
  );
  return task;
}

export type TaskPatch = Partial<Omit<TaskInput, "parentId" | "type">> & { type?: TaskType; /** true pauses the timer, false resumes it */ paused?: boolean };

export async function updateTask(ctx: MemberContext, id: string, patch: TaskPatch) {
  const task = await loadTask(ctx, id);
  if (!mayEdit(ctx, task)) throw new Forbidden("You can only edit tasks your role allows.");

  const data: Prisma.TaskUncheckedUpdateInput = {};
  const history: { field: string; fromValue: string; toValue: string }[] = [];
  const log = (field: string, from: unknown, to: unknown) => history.push({ field, fromValue: String(from ?? ""), toValue: String(to ?? "") });

  if (patch.title !== undefined && patch.title.trim() && patch.title.trim() !== task.title) {
    data.title = patch.title.trim();
    log("title", task.title, data.title);
  }
  if (patch.description !== undefined && patch.description !== task.description) {
    data.description = patch.description;
    log("description", "", "updated");
  }
  if (patch.type !== undefined && patch.type !== task.type && task.type !== "EPIC" && task.type !== "SUBTASK" && patch.type !== "EPIC" && patch.type !== "SUBTASK") {
    data.type = patch.type;
    log("type", task.type, patch.type);
  }
  if (patch.priority !== undefined && patch.priority !== task.priority) {
    data.priority = patch.priority;
    log("priority", PRIORITY[task.priority].label, PRIORITY[patch.priority].label);
  }
  if (patch.dueDate !== undefined && (patch.dueDate?.getTime() ?? null) !== (task.dueDate?.getTime() ?? null)) {
    data.dueDate = patch.dueDate;
    log("deadline", task.dueDate?.toISOString().slice(0, 10), patch.dueDate?.toISOString().slice(0, 10));
  }
  if (patch.startDate !== undefined && (patch.startDate?.getTime() ?? null) !== (task.startDate?.getTime() ?? null)) {
    data.startDate = patch.startDate;
    log("start date", task.startDate?.toISOString().slice(0, 10), patch.startDate?.toISOString().slice(0, 10));
  }
  if (patch.labels !== undefined) {
    const labels = cleanLabels(patch.labels);
    if (labels.join(",") !== task.labels.join(",")) {
      data.labels = labels;
      log("labels", task.labels.join(", "), labels.join(", ") || "none");
    }
  }
  if (patch.estimateMinutes !== undefined && patch.estimateMinutes !== task.estimateMinutes) {
    data.estimateMinutes = patch.estimateMinutes;
    log("estimate", task.estimateMinutes ? fmtDuration(task.estimateMinutes) : "", patch.estimateMinutes ? fmtDuration(patch.estimateMinutes) : "none");
  }
  if (patch.reporterId !== undefined && patch.reporterId && patch.reporterId !== task.reporterId) {
    const u = await prisma.user.findFirst({ where: { id: patch.reporterId, memberships: { some: { organizationId: ctx.orgId } } }, select: { name: true } });
    if (u) {
      data.reporterId = patch.reporterId;
      log("reporter", "", u.name);
    }
  }
  if (patch.storyPoints !== undefined && patch.storyPoints !== task.storyPoints) {
    data.storyPoints = patch.storyPoints;
    log("story points", task.storyPoints, patch.storyPoints);
  }
  if (patch.clientId !== undefined && patch.clientId !== task.clientId) {
    data.clientId = patch.clientId;
    log("client brand", "", "changed");
  }
  if (patch.channelId !== undefined && patch.channelId !== task.channelId) {
    data.channelId = patch.channelId;
    log("channel", "", "changed");
  }

  let notifyAssignee: string | null = null;
  if (patch.assigneeId !== undefined && patch.assigneeId !== task.assigneeId) {
    const u = patch.assigneeId ? await prisma.user.findUnique({ where: { id: patch.assigneeId }, select: { name: true } }) : null;
    data.assigneeId = patch.assigneeId;
    log("assignee", "", u?.name ?? "Unassigned");
    notifyAssignee = patch.assigneeId;
  }

  // Project placement. Choosing a campaign (epic) places the task in that campaign's project.
  let projectId = task.projectId;
  let moved = false;
  if (task.type !== "EPIC" && patch.epicId !== undefined && patch.epicId !== task.epicId) {
    if (patch.epicId) {
      const epic = await prisma.task.findFirst({ where: { id: patch.epicId, organizationId: ctx.orgId, type: "EPIC" } });
      if (!epic) throw new Forbidden("That campaign no longer exists.");
      data.epicId = epic.id;
      log("campaign", "", epic.title);
      if (epic.projectId !== projectId) {
        projectId = epic.projectId;
        moved = true;
      }
    } else {
      data.epicId = null;
      log("campaign", "", "none");
    }
  }
  if (!moved && patch.projectId !== undefined && patch.projectId !== task.projectId && patch.projectId) {
    projectId = patch.projectId;
    moved = true;
    if (data.epicId === undefined && task.epicId) data.epicId = null;
  }

  let category: StatusCategory = task.statusCategory;
  if (moved && projectId) {
    const project = await assertProject(ctx, projectId);
    const status = await firstStatus(projectId, task.statusCategory);
    data.projectId = projectId;
    data.workflowStatusId = status?.id ?? null;
    data.sprintId = null;
    if (status) category = status.category;
    log("project", task.project?.name ?? "none", project.name);
    await prisma.task.updateMany({ where: { parentId: task.id }, data: { projectId } });
  }

  if (patch.workflowStatusId !== undefined && patch.workflowStatusId && projectId && !moved && patch.workflowStatusId !== task.workflowStatusId) {
    const status = await prisma.workflowStatus.findFirst({ where: { id: patch.workflowStatusId, projectId } });
    if (status) {
      data.workflowStatusId = status.id;
      category = status.category;
      log("status", "", status.name);
    }
  } else if (patch.statusCategory !== undefined && patch.statusCategory !== task.statusCategory) {
    category = patch.statusCategory;
    if (projectId) {
      const status = await firstStatus(projectId, category);
      data.workflowStatusId = status?.id ?? null;
      log("status", STATUS[task.statusCategory].label, status?.name ?? STATUS[category].label);
    } else {
      log("status", STATUS[task.statusCategory].label, STATUS[category].label);
    }
  }
  if (category !== task.statusCategory || moved) {
    data.statusCategory = category;
    data.completedAt = category === "DONE" ? (task.completedAt ?? new Date()) : null;
    data.resolution = category === "DONE" ? (task.resolution ?? "DONE") : null;
  }
  if (patch.resolution && category === "DONE" && patch.resolution in RESOLUTION && patch.resolution !== task.resolution) {
    data.resolution = patch.resolution;
    log("resolution", task.resolution ? RESOLUTION[task.resolution]?.label : "", RESOLUTION[patch.resolution]!.label);
  }

  if (patch.sprintId !== undefined && patch.sprintId !== task.sprintId && task.type !== "EPIC" && !moved) {
    if (patch.sprintId) {
      const sprint = await prisma.sprint.findFirst({ where: { id: patch.sprintId, projectId: projectId ?? "-" } });
      if (sprint && sprint.state !== "COMPLETED") {
        data.sprintId = sprint.id;
        log("sprint", "", sprint.name);
      }
    } else {
      data.sprintId = null;
      log("sprint", "", "backlog");
    }
  }

  // ---- pause, work-in-progress limits and the timer ----
  const now = new Date();
  const tracked = task.type !== "EPIC";
  const nextAssignee = patch.assigneeId !== undefined ? patch.assigneeId : task.assigneeId;
  const wasPaused = Boolean(task.pausedAt) && task.statusCategory === "IN_PROGRESS";
  let nowPaused = wasPaused && category === "IN_PROGRESS";
  if (patch.paused === true && !nowPaused) {
    if (category !== "IN_PROGRESS" || !tracked) throw new Forbidden("Only a task that is in progress can be paused.");
    nowPaused = true;
  } else if (patch.paused === false) {
    nowPaused = false;
  }
  const wasActive = tracked && task.statusCategory === "IN_PROGRESS" && !wasPaused;
  const nowActive = tracked && category === "IN_PROGRESS" && !nowPaused;
  const handedOver = nextAssignee !== task.assigneeId;
  const usesSlot = (await prisma.task.count({ where: { parentId: task.id } })) === 0;
  const who = { orgId: ctx.orgId, userId: nextAssignee ?? "", actingUserId: ctx.user.id, excludeTaskId: task.id };
  if (nextAssignee && usesSlot && nowActive && (!wasActive || handedOver)) await assertCanStart(prisma, who);
  if (nextAssignee && usesSlot && nowPaused && (!wasPaused || handedOver)) await assertCanPause(prisma, who);
  if (nowPaused !== wasPaused) {
    data.pausedAt = nowPaused ? now : null;
    if (nowPaused) data.pauseCount = { increment: 1 };
    if (category === "IN_PROGRESS") log("timer", nowPaused ? "running" : "paused", nowPaused ? "paused" : "running");
  }

  const updated = await prisma.$transaction(async (tx) => {
    let workSeconds = task.workSeconds;
    if (task.activeSince && (!nowActive || handedOver)) {
      const closed = await closeEntry(tx, task.id, now, workSeconds);
      workSeconds = closed.workSeconds;
      Object.assign(data, closed);
    }
    if (nowActive && (!task.activeSince || handedOver)) Object.assign(data, await openEntry(tx, task.id, nextAssignee, now, task.startedAt));
    if (moved && projectId) data.number = await nextNumber(tx, projectId);
    if (patch.campaign && task.type === "EPIC") {
      const c = patch.campaign;
      const fields = {
        ...(c.promoType !== undefined ? { promoType: c.promoType } : {}),
        ...(c.startDate !== undefined ? { startDate: c.startDate } : {}),
        ...(c.endDate !== undefined ? { endDate: c.endDate } : {}),
        ...(c.budget !== undefined ? { budget: c.budget } : {}),
        ...(c.status !== undefined ? { status: c.status } : {}),
      };
      await tx.campaignDetail.upsert({ where: { taskId: task.id }, create: { taskId: task.id, ...fields }, update: fields });
      history.push({ field: "campaign details", fromValue: "", toValue: "updated" });
    }
    if (history.length) await tx.taskHistory.createMany({ data: history.map((h) => ({ ...h, taskId: task.id, userId: ctx.user.id })) });
    return tx.task.update({ where: { id: task.id }, data });
  });

  if (notifyAssignee) {
    await notify(
      [notifyAssignee],
      { kind: "assigned", title: `Assigned to you: ${updated.title}`, body: `${ctx.user.name} assigned you a task.`, link: `/tasks?open=${task.id}`, orgId: ctx.orgId },
      ctx.user.id,
    );
  }
  if (category === "DONE" && task.statusCategory !== "DONE") {
    await notify(
      [task.reporterId, ...(await watcherIds(task.id))],
      { kind: "completed", title: `Completed: ${updated.title}`, body: `${ctx.user.name} marked this task done.`, link: `/tasks?open=${task.id}`, orgId: ctx.orgId },
      ctx.user.id,
    );
  }
  return updated;
}

/** Moves a card: optional new column / sprint, and a position between two neighbours. */
export async function moveTask(
  ctx: MemberContext,
  id: string,
  to: { workflowStatusId?: string; statusCategory?: StatusCategory; sprintId?: string | null; beforeId?: string | null; afterId?: string | null },
) {
  const patch: TaskPatch = {};
  if (to.workflowStatusId) patch.workflowStatusId = to.workflowStatusId;
  if (to.statusCategory) patch.statusCategory = to.statusCategory;
  if (to.sprintId !== undefined) patch.sprintId = to.sprintId;
  const task = await updateTask(ctx, id, patch);
  if (to.beforeId !== undefined || to.afterId !== undefined) {
    const neighbours = await prisma.task.findMany({
      where: { id: { in: [to.beforeId, to.afterId].filter((x): x is string => Boolean(x)) }, organizationId: ctx.orgId },
      select: { id: true, rank: true },
    });
    const prev = neighbours.find((n) => n.id === to.afterId)?.rank;
    const next = neighbours.find((n) => n.id === to.beforeId)?.rank;
    await prisma.task.update({ where: { id: task.id }, data: { rank: rankBetween(prev, next) } });
  }
  return task;
}

export async function deleteTask(ctx: MemberContext, id: string) {
  const task = await loadTask(ctx, id);
  const allowed = canOnTask(ctx.actor, "delete", task) || (task.type === "EPIC" && can(ctx.perms, "campaigns", "delete"));
  if (!allowed) throw new Forbidden();
  await prisma.task.delete({ where: { id: task.id } });
}

export async function setApproval(ctx: MemberContext, id: string, action: "submit" | "approve" | "changes", note = "") {
  const task = await loadTask(ctx, id);
  let next: ApprovalStatus;
  if (action === "submit") {
    if (!mayEdit(ctx, task)) throw new Forbidden();
    next = "PENDING_REVIEW";
  } else {
    if (!can(ctx.perms, "approvals", "approve")) throw new Forbidden("Your role cannot approve work.");
    next = action === "approve" ? "APPROVED" : "CHANGES_REQUESTED";
  }
  await prisma.$transaction([
    prisma.task.update({ where: { id: task.id }, data: { approvalStatus: next } }),
    prisma.taskHistory.create({
      data: { taskId: task.id, userId: ctx.user.id, field: "approval", fromValue: APPROVAL[task.approvalStatus].label, toValue: APPROVAL[next].label + (note ? ` - ${note}` : "") },
    }),
    ...(note ? [prisma.taskComment.create({ data: { taskId: task.id, authorId: ctx.user.id, body: note } })] : []),
  ]);
  const link = `/tasks?open=${task.id}`;
  if (action === "submit") {
    const reviewers = await usersWithPermission(ctx.orgId, "approvals", "approve");
    await notify(reviewers, { kind: "approval", title: `Review requested: ${task.title}`, body: `${ctx.user.name} submitted this for approval.`, link, orgId: ctx.orgId }, ctx.user.id);
  } else {
    await notify(
      [task.assigneeId, task.reporterId],
      { kind: "approval", title: `${APPROVAL[next].label}: ${task.title}`, body: note || `${ctx.user.name} reviewed this task.`, link, orgId: ctx.orgId },
      ctx.user.id,
    );
  }
}

export async function addComment(ctx: MemberContext, id: string, body: string) {
  const task = await loadTask(ctx, id);
  if (!canOnTask(ctx.actor, "view", task) && !(task.type === "EPIC" && can(ctx.perms, "campaigns", "view"))) throw new Forbidden();
  const text = body.trim();
  if (!text) return;
  await prisma.taskComment.create({ data: { taskId: task.id, authorId: ctx.user.id, body: text } });

  const lower = text.toLowerCase();
  const people = await prisma.user.findMany({
    where: { active: true, memberships: { some: { organizationId: ctx.orgId } } },
    select: { id: true, name: true },
  });
  const mentioned = people.filter((p) => p.name && lower.includes(`@${p.name.toLowerCase()}`)).map((p) => p.id);
  const link = `/tasks?open=${task.id}`;
  await notify(mentioned, { kind: "mention", title: `${ctx.user.name} mentioned you`, body: `On "${task.title}": ${text.slice(0, 200)}`, link, orgId: ctx.orgId }, ctx.user.id);
  await notify(
    [task.assigneeId, task.reporterId, ...(await watcherIds(task.id))].filter((u) => !mentioned.includes(u ?? "")),
    { kind: "comment", title: `New comment: ${task.title}`, body: `${ctx.user.name}: ${text.slice(0, 200)}`, link, orgId: ctx.orgId },
    ctx.user.id,
  );
}

/** Everything the task panel needs, or null when the member may not see the task. */
export async function getTaskDetail(ctx: MemberContext, id: string) {
  const task = await prisma.task.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: {
      ...taskInclude,
      reporter: { select: { id: true, name: true } },
      parent: { select: { id: true, title: true } },
      subtasks: { include: taskInclude, orderBy: { rank: "asc" } },
      comments: { include: { author: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      history: { include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 60 },
      attachments: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
      links: { include: { addedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
      watchers: { include: { user: { select: { id: true, name: true } } } },
      workLogs: { include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 },
      relationsFrom: { include: { to: { include: taskInclude } } },
      relationsTo: { include: { from: { include: taskInclude } } },
    },
  });
  if (!task) return null;
  const visible = canOnTask(ctx.actor, "view", task) || (task.type === "EPIC" && can(ctx.perms, "campaigns", "view"));
  if (!visible) return null;

  const [statuses, sprints, epics] = task.projectId
    ? await Promise.all([
        prisma.workflowStatus.findMany({ where: { projectId: task.projectId }, orderBy: { order: "asc" } }),
        prisma.sprint.findMany({ where: { projectId: task.projectId, state: { not: "COMPLETED" } }, orderBy: { createdAt: "asc" } }),
        prisma.task.findMany({ where: { projectId: task.projectId, type: "EPIC" }, select: { id: true, title: true }, orderBy: { rank: "asc" } }),
      ])
    : [[], [], []];

  const spent = await prisma.workLog.aggregate({ where: { taskId: task.id }, _sum: { minutes: true } });
  const mayView = (t: TaskRow) => canOnTask(ctx.actor, "view", t) || (t.type === "EPIC" && can(ctx.perms, "campaigns", "view"));
  const related = (id: string, kind: string, t: TaskRow) => {
    const v = toTaskView(t);
    return { id, kind, task: { id: v.id, key: v.key, type: v.type, title: v.title, statusCategory: v.statusCategory, statusName: v.statusName, assigneeName: v.assigneeName } };
  };
  const relations = [
    ...task.relationsFrom.filter((r) => mayView(r.to)).map((r) => related(r.id, r.type === "BLOCKS" ? "blocks" : r.type === "DUPLICATES" ? "duplicates" : "relates", r.to)),
    ...task.relationsTo.filter((r) => mayView(r.from)).map((r) => related(r.id, r.type === "BLOCKS" ? "blockedBy" : r.type === "DUPLICATES" ? "duplicatedBy" : "relates", r.from)),
  ];

  return {
    task: {
      ...toTaskView(task),
      description: task.description,
      channelId: task.channelId,
      reporterId: task.reporterId,
      startDate: task.startDate?.toISOString() ?? null,
      pauseCount: task.pauseCount,
      labels: task.labels,
      estimateMinutes: task.estimateMinutes,
      spentMinutes: spent._sum.minutes ?? 0,
      resolution: task.resolution,
      updatedAt: task.updatedAt.toISOString(),
      completedAt: task.completedAt?.toISOString() ?? null,
      reporterName: task.reporter?.name ?? null,
      parentTitle: task.parent?.title ?? null,
      createdAt: task.createdAt.toISOString(),
      campaign: task.campaign
        ? {
            promoType: task.campaign.promoType,
            status: task.campaign.status,
            budget: Number(task.campaign.budget),
            startDate: task.campaign.startDate?.toISOString() ?? null,
            endDate: task.campaign.endDate?.toISOString() ?? null,
          }
        : null,
    },
    subtasks: task.subtasks.map(toTaskView),
    comments: task.comments.map((c) => ({ id: c.id, body: c.body, author: c.author?.name ?? "Someone", at: c.createdAt.toISOString() })),
    history: task.history.map((h) => ({ id: h.id, field: h.field, from: h.fromValue, to: h.toValue, user: h.user?.name ?? "System", at: h.createdAt.toISOString() })),
    attachments: task.attachments.map((a) => ({ id: a.id, name: a.name, size: a.size, by: a.uploadedBy?.name ?? "", at: a.createdAt.toISOString() })),
    links: task.links.map((l) => ({ id: l.id, url: l.url, kind: l.kind, title: l.title, description: l.description, image: l.image, isPublic: l.isPublic, by: l.addedBy?.name ?? "", at: l.createdAt.toISOString() })),
    watchers: task.watchers.map((w) => ({ id: w.user.id, name: w.user.name })),
    watching: task.watchers.some((w) => w.userId === ctx.user.id),
    workLogs: task.workLogs.map((w) => ({ id: w.id, minutes: w.minutes, note: w.note, user: w.user?.name ?? "Someone", mine: w.userId === ctx.user.id, at: w.createdAt.toISOString() })),
    relations,
    statuses: statuses.map((s) => ({ id: s.id, name: s.name, category: s.category })),
    sprints: sprints.map((s) => ({ id: s.id, name: s.name, state: s.state })),
    epics: epics.filter((e) => e.id !== task.id),
    canEdit: mayEdit(ctx, task),
    canDelete: canOnTask(ctx.actor, "delete", task) || (task.type === "EPIC" && can(ctx.perms, "campaigns", "delete")),
    canApprove: can(ctx.perms, "approvals", "approve"),
  };
}

export type TaskDetail = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;

/** Choices for task forms: people, brands, channels, projects and campaigns the member can use. */
export async function getTaskOptions(ctx: MemberContext) {
  const [users, clients, channels, projects, epics] = await Promise.all([
    prisma.user.findMany({ where: { active: true, memberships: { some: { organizationId: ctx.orgId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.channel.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true, kind: true }, orderBy: { order: "asc" } }),
    prisma.project.findMany({ where: { organizationId: ctx.orgId, archived: false }, select: { id: true, key: true, name: true, leadId: true, clientId: true }, orderBy: { name: "asc" } }),
    prisma.task.findMany({
      where: { organizationId: ctx.orgId, type: "EPIC", project: { archived: false } },
      select: { id: true, title: true, projectId: true, campaign: { select: { taskId: true } } },
      orderBy: { rank: "asc" },
    }),
  ]);
  const visible = projects.filter((p) => canOnProject(ctx.actor, "view", p));
  const ids = new Set(visible.map((p) => p.id));
  return {
    users,
    clients,
    channels,
    projects: visible.map((p) => ({ id: p.id, key: p.key, name: p.name, clientId: p.clientId })),
    epics: epics.filter((e) => e.projectId && ids.has(e.projectId)).map((e) => ({ id: e.id, title: e.title, projectId: e.projectId!, isCampaign: Boolean(e.campaign) })),
    canCreate: can(ctx.perms, "tasks", "create"),
  };
}

export type TaskOptions = Awaited<ReturnType<typeof getTaskOptions>>;
