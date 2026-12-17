"use server";

import { syncColumnTracking } from "@/lib/work-tracking";
import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { parseDateInput } from "@/lib/format";
import { snapshotSprint } from "@/lib/jobs";
import { can, canOnProject } from "@/lib/permissions";
import { DEFAULT_WORKFLOW } from "@/lib/seed";
import { Forbidden, requireMember } from "@/lib/session";

const id = z.string().min(1).max(40);
const optId = z
  .string()
  .max(40)
  .nullish()
  .transform((v) => v || null);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");
const category = z.enum(["TODO", "IN_PROGRESS", "DONE"]);

/* ---------- helpers ---------- */

async function projectFor(projectId: string, action: "view" | "edit" | "delete") {
  const ctx = await requireMember();
  const project = await prisma.project.findFirst({ where: { id: id.parse(projectId), organizationId: ctx.orgId } });
  if (!project) throw new Forbidden("That project no longer exists.");
  if (!canOnProject(ctx.actor, action, project)) {
    throw new Forbidden(action === "view" ? "You do not have access to that project." : `Your role cannot ${action} this project.`);
  }
  return { ctx, project };
}

async function sprintFor(sprintId: string) {
  const ctx = await requireMember();
  const sprint = await prisma.sprint.findFirst({ where: { id: id.parse(sprintId), project: { organizationId: ctx.orgId } }, include: { project: true } });
  if (!sprint) throw new Forbidden("That sprint no longer exists.");
  if (!can(ctx.perms, "sprints", "manage")) throw new Forbidden("Your role cannot manage sprints.");
  if (!canOnProject(ctx.actor, "view", sprint.project)) throw new Forbidden("You do not have access to that project.");
  return { ctx, sprint };
}

async function statusFor(statusId: string) {
  const ctx = await requireMember();
  const status = await prisma.workflowStatus.findFirst({ where: { id: id.parse(statusId), project: { organizationId: ctx.orgId } }, include: { project: true } });
  if (!status) throw new Forbidden("That column no longer exists.");
  if (!canOnProject(ctx.actor, "edit", status.project)) throw new Forbidden("Your role cannot edit this project.");
  return { ctx, status };
}

/** Keeps only ids of active people in the agency. */
async function validUserIds(orgId: string, ids: (string | null | undefined)[]) {
  const wanted = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!wanted.length) return [];
  const rows = await prisma.user.findMany({ where: { id: { in: wanted }, active: true, memberships: { some: { organizationId: orgId } } }, select: { id: true } });
  return rows.map((r) => r.id);
}

async function validClientId(orgId: string, clientId: string | null) {
  if (!clientId) return null;
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId: orgId }, select: { id: true } });
  if (!client) throw new Forbidden("That client brand no longer exists.");
  return client.id;
}

/* ---------- projects ---------- */

const createSchema = z.object({
  name: z.string().trim().min(1, "A project name is required.").max(80, "Keep the name under 80 characters."),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,6}$/, "The key must be 2 to 6 letters, for example FM."),
  description: z.string().max(2000).optional(),
  clientId: optId,
  leadId: optId,
  memberIds: z.array(id).max(500).optional(),
});

export type CreateProjectValues = z.input<typeof createSchema>;

export async function createProjectAction(values: CreateProjectValues) {
  return run(async () => {
    const ctx = await requireMember();
    if (!can(ctx.perms, "projects", "create")) throw new Forbidden("Your role cannot create projects.");
    const v = createSchema.parse(values);
    const taken = await prisma.project.findUnique({ where: { organizationId_key: { organizationId: ctx.orgId, key: v.key } }, select: { id: true } });
    if (taken) throw new Forbidden(`Another project already uses the key ${v.key}. Choose a different one.`);

    const clientId = await validClientId(ctx.orgId, v.clientId);
    const leadId = (await validUserIds(ctx.orgId, [v.leadId]))[0] ?? ctx.user.id;
    const memberIds = await validUserIds(ctx.orgId, [leadId, ...(v.memberIds ?? [])]);
    if (!memberIds.includes(leadId)) memberIds.push(leadId);

    const project = await prisma.project.create({
      data: {
        organizationId: ctx.orgId,
        key: v.key,
        name: v.name,
        description: v.description?.trim() ?? "",
        clientId,
        leadId,
        statuses: { create: DEFAULT_WORKFLOW.map(([name, cat], order) => ({ name, category: cat, order })) },
        members: { create: memberIds.map((userId) => ({ userId })) },
      },
    });
    return { id: project.id, key: project.key };
  });
}

const detailsSchema = z.object({
  name: z.string().trim().min(1, "A project name is required.").max(80, "Keep the name under 80 characters."),
  description: z.string().max(2000).optional(),
  clientId: optId,
  leadId: optId,
});

export async function updateProjectAction(projectId: string, values: z.input<typeof detailsSchema>) {
  return run(async () => {
    const { ctx, project } = await projectFor(projectId, "edit");
    const v = detailsSchema.parse(values);
    const clientId = await validClientId(ctx.orgId, v.clientId);
    // The current lead may stay even if they have since been deactivated; a new lead must be active.
    const leadId = v.leadId ? (v.leadId === project.leadId ? v.leadId : ((await validUserIds(ctx.orgId, [v.leadId]))[0] ?? null)) : null;
    if (v.leadId && !leadId) throw new Forbidden("That person is no longer active in the agency.");
    await prisma.$transaction([
      prisma.project.update({ where: { id: project.id }, data: { name: v.name, description: v.description?.trim() ?? "", clientId, leadId } }),
      ...(leadId
        ? [prisma.projectMember.upsert({ where: { projectId_userId: { projectId: project.id, userId: leadId } }, create: { projectId: project.id, userId: leadId }, update: {} })]
        : []),
    ]);
    return null;
  });
}

export async function setProjectArchivedAction(projectId: string, archived: boolean) {
  return run(async () => {
    const { project } = await projectFor(projectId, "edit");
    await prisma.project.update({ where: { id: project.id }, data: { archived: Boolean(archived) } });
    return null;
  });
}

export async function deleteProjectAction(projectId: string, confirmKey: string) {
  return run(async () => {
    const { project } = await projectFor(projectId, "delete");
    if (String(confirmKey).trim().toUpperCase() !== project.key) throw new Forbidden(`Type the project key ${project.key} to confirm.`);
    await prisma.project.delete({ where: { id: project.id } });
    return null;
  });
}

export async function addProjectMemberAction(projectId: string, userId: string) {
  return run(async () => {
    const { ctx, project } = await projectFor(projectId, "edit");
    const [valid] = await validUserIds(ctx.orgId, [id.parse(userId)]);
    if (!valid) throw new Forbidden("That person is no longer active in the agency.");
    await prisma.projectMember.upsert({ where: { projectId_userId: { projectId: project.id, userId: valid } }, create: { projectId: project.id, userId: valid }, update: {} });
    return null;
  });
}

export async function removeProjectMemberAction(projectId: string, userId: string) {
  return run(async () => {
    const { project } = await projectFor(projectId, "edit");
    const uid = id.parse(userId);
    if (uid === project.leadId) throw new Forbidden("The project lead cannot be removed. Choose another lead first.");
    await prisma.projectMember.deleteMany({ where: { projectId: project.id, userId: uid } });
    return null;
  });
}

/* ---------- workflow columns ---------- */

const columnName = z.string().trim().min(1, "A column name is required.").max(40, "Keep the column name under 40 characters.");

export async function addStatusAction(projectId: string, values: { name: string; category: string }) {
  return run(async () => {
    const { project } = await projectFor(projectId, "edit");
    const name = columnName.parse(values.name);
    const cat = category.parse(values.category);
    const last = await prisma.workflowStatus.findFirst({ where: { projectId: project.id }, orderBy: { order: "desc" }, select: { order: true } });
    await prisma.workflowStatus.create({ data: { projectId: project.id, name, category: cat, order: (last?.order ?? -1) + 1 } });
    return null;
  });
}

/** Refuses a change that would leave the project without a "To do" or a "Done" column. */
async function assertNotLastOfCategory(status: { id: string; projectId: string; category: string }, verb: string) {
  if (status.category !== "TODO" && status.category !== "DONE") return;
  const others = await prisma.workflowStatus.count({ where: { projectId: status.projectId, category: status.category, id: { not: status.id } } });
  if (!others) {
    const label = status.category === "TODO" ? "To do" : "Done";
    throw new Forbidden(`A project needs at least one "${label}" column, so this one cannot be ${verb}.`);
  }
}

export async function updateStatusAction(statusId: string, values: { name?: string; category?: string }) {
  return run(async () => {
    const { status } = await statusFor(statusId);
    const name = values.name !== undefined ? columnName.parse(values.name) : status.name;
    const cat = values.category !== undefined ? category.parse(values.category) : status.category;
    if (cat !== status.category) {
      await assertNotLastOfCategory(status, "moved to another group");
      const now = new Date();
      await prisma.$transaction([
        prisma.workflowStatus.update({ where: { id: status.id }, data: { name, category: cat } }),
        ...(cat === "DONE"
          ? [
              prisma.task.updateMany({ where: { workflowStatusId: status.id, completedAt: null }, data: { completedAt: now } }),
              prisma.task.updateMany({ where: { workflowStatusId: status.id }, data: { statusCategory: "DONE" } }),
            ]
          : [prisma.task.updateMany({ where: { workflowStatusId: status.id }, data: { statusCategory: cat, completedAt: null } })]),
      ]);
      await syncColumnTracking(status.id, cat);
    } else if (name !== status.name) {
      await prisma.workflowStatus.update({ where: { id: status.id }, data: { name } });
    }
    return null;
  });
}

export async function moveStatusAction(statusId: string, direction: "up" | "down") {
  return run(async () => {
    const { status } = await statusFor(statusId);
    const all = await prisma.workflowStatus.findMany({ where: { projectId: status.projectId }, orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } });
    const from = all.findIndex((s) => s.id === status.id);
    const to = direction === "up" ? from - 1 : from + 1;
    if (from < 0 || to < 0 || to >= all.length) return null;
    [all[from], all[to]] = [all[to]!, all[from]!];
    await prisma.$transaction(all.map((s, order) => prisma.workflowStatus.update({ where: { id: s.id }, data: { order } })));
    return null;
  });
}

export async function deleteStatusAction(statusId: string) {
  return run(async () => {
    const { status } = await statusFor(statusId);
    const used = await prisma.task.count({ where: { workflowStatusId: status.id } });
    if (used) throw new Forbidden(`${used} task${used === 1 ? " is" : "s are"} in this column. Move them to another column first.`);
    await assertNotLastOfCategory(status, "deleted");
    await prisma.workflowStatus.delete({ where: { id: status.id } });
    return null;
  });
}

/* ---------- sprints ---------- */

export async function createSprintAction(projectId: string) {
  return run(async () => {
    const { ctx, project } = await projectFor(projectId, "view");
    if (!can(ctx.perms, "sprints", "manage")) throw new Forbidden("Your role cannot manage sprints.");
    const count = await prisma.sprint.count({ where: { projectId: project.id } });
    const sprint = await prisma.sprint.create({ data: { projectId: project.id, name: `${project.key} Sprint ${count + 1}` } });
    return { id: sprint.id };
  });
}

const sprintSchema = z.object({
  name: z.string().trim().min(1, "A sprint name is required.").max(80, "Keep the name under 80 characters."),
  goal: z.string().trim().max(500, "Keep the goal under 500 characters.").optional(),
  startDate: day.nullish().or(z.literal("")),
  endDate: day.nullish().or(z.literal("")),
});

export type SprintValues = z.input<typeof sprintSchema>;

function sprintDates(v: { startDate?: string | null; endDate?: string | null }) {
  const startDate = parseDateInput(v.startDate || null);
  const endDate = parseDateInput(v.endDate || null);
  if (startDate && endDate && endDate < startDate) throw new Forbidden("The end date must be on or after the start date.");
  return { startDate, endDate };
}

export async function updateSprintAction(sprintId: string, values: SprintValues) {
  return run(async () => {
    const { sprint } = await sprintFor(sprintId);
    const v = sprintSchema.parse(values);
    const { startDate, endDate } = sprintDates(v);
    if (sprint.state !== "PLANNED" && (!startDate || !endDate)) throw new Forbidden("A started sprint needs a start and an end date.");
    await prisma.sprint.update({ where: { id: sprint.id }, data: { name: v.name, goal: v.goal ?? "", startDate, endDate } });
    return null;
  });
}

export async function startSprintAction(sprintId: string, values: SprintValues) {
  return run(async () => {
    const { sprint } = await sprintFor(sprintId);
    if (sprint.state !== "PLANNED") throw new Forbidden("Only a planned sprint can be started.");
    const v = sprintSchema.parse(values);
    const { startDate, endDate } = sprintDates(v);
    if (!startDate || !endDate) throw new Forbidden("Choose a start and an end date.");
    const active = await prisma.sprint.findFirst({ where: { projectId: sprint.projectId, state: "ACTIVE" }, select: { name: true } });
    if (active) throw new Forbidden(`"${active.name}" is still active. Complete it before starting another sprint.`);
    await prisma.sprint.update({ where: { id: sprint.id }, data: { name: v.name, goal: v.goal ?? "", startDate, endDate, state: "ACTIVE", completedAt: null } });
    await snapshotSprint(sprint.id);
    return null;
  });
}

/** Completes the active sprint. Unfinished tasks go to the backlog (null) or to a planned sprint. */
export async function completeSprintAction(sprintId: string, destinationSprintId: string | null) {
  return run(async () => {
    const { ctx, sprint } = await sprintFor(sprintId);
    if (sprint.state !== "ACTIVE") throw new Forbidden("Only the active sprint can be completed.");
    let destination: { id: string; name: string } | null = null;
    if (destinationSprintId) {
      destination = await prisma.sprint.findFirst({ where: { id: id.parse(destinationSprintId), projectId: sprint.projectId, state: "PLANNED" }, select: { id: true, name: true } });
      if (!destination) throw new Forbidden("Unfinished tasks can only move to the backlog or a planned sprint.");
    }
    await snapshotSprint(sprint.id);
    const open = await prisma.task.findMany({ where: { sprintId: sprint.id, statusCategory: { not: "DONE" } }, select: { id: true } });
    const ids = open.map((t) => t.id);
    await prisma.$transaction([
      prisma.task.updateMany({ where: { id: { in: ids } }, data: { sprintId: destination?.id ?? null } }),
      prisma.taskHistory.createMany({
        data: ids.map((taskId) => ({ taskId, userId: ctx.user.id, field: "sprint", fromValue: sprint.name, toValue: destination?.name ?? "backlog" })),
      }),
      prisma.sprint.update({ where: { id: sprint.id }, data: { state: "COMPLETED", completedAt: new Date() } }),
    ]);
    return { moved: ids.length };
  });
}

export async function deleteSprintAction(sprintId: string) {
  return run(async () => {
    const { sprint } = await sprintFor(sprintId);
    if (sprint.state !== "PLANNED") throw new Forbidden("Only a planned sprint can be deleted.");
    await prisma.$transaction([
      prisma.task.updateMany({ where: { sprintId: sprint.id }, data: { sprintId: null } }),
      prisma.sprint.delete({ where: { id: sprint.id } }),
    ]);
    return null;
  });
}
