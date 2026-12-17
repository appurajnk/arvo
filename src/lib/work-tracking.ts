import type { Prisma, StatusCategory } from "@prisma/client";
import { prisma } from "./db";
import { taskKey } from "./format";
import { Forbidden } from "./session";
import { getSettings } from "./settings";
import { limitMessage } from "./work-math";

export { average, limitMessage, median, trackedSeconds } from "./work-math";

/**
 * Work-in-progress limits and automatic time tracking.
 *
 * A task is "active" while it sits in an in-progress column and is not paused. While active
 * its timer runs. Each person may have only so many active and so many paused tasks at once;
 * both numbers are set in the platform panel (0 = no limit).
 */

type Db = Prisma.TransactionClient | typeof prisma;

export async function getWorkLimits() {
  const s = await getSettings("work");
  const n = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : fallback);
  return { maxInProgress: n(s.maxInProgress, 1), maxPaused: n(s.maxPaused, 2) };
}

type Who = { orgId: string; userId: string; actingUserId: string; excludeTaskId?: string };

async function others(db: Db, w: Who, paused: boolean) {
  return db.task.findMany({
    where: {
      organizationId: w.orgId,
      assigneeId: w.userId,
      statusCategory: "IN_PROGRESS",
      type: { not: "EPIC" },
      pausedAt: paused ? { not: null } : null,
      // A task broken into subtasks is tracked through its subtasks, so it does not use a slot itself.
      subtasks: { none: {} },
      ...(w.excludeTaskId ? { id: { not: w.excludeTaskId } } : {}),
    },
    select: { title: true, number: true, project: { select: { key: true } } },
    orderBy: { updatedAt: "desc" },
  });
}

async function check(db: Db, w: Who, kind: "start" | "pause") {
  const limits = await getWorkLimits();
  const limit = kind === "start" ? limits.maxInProgress : limits.maxPaused;
  if (!limit) return;
  const rows = await others(db, w, kind === "pause");
  if (rows.length < limit) return;
  const first = rows[0]!;
  const key = taskKey(first.project?.key, first.number);
  const example = `${key ? `${key} ` : ""}"${first.title.slice(0, 60)}"${rows.length > 1 ? ` and ${rows.length - 1} more` : ""}`;
  const self = w.userId === w.actingUserId;
  const name = self ? "" : ((await db.user.findUnique({ where: { id: w.userId }, select: { name: true } }))?.name ?? "This person");
  throw new Forbidden(limitMessage(kind, { self, name }, rows.length, limit, example));
}

/** Throws when the person is already working on as many tasks as allowed. */
export const assertCanStart = (db: Db, w: Who) => check(db, w, "start");
/** Throws when the person already has as many paused tasks as allowed. */
export const assertCanPause = (db: Db, w: Who) => check(db, w, "pause");

/** Starts a stretch of work. Returns the Task fields to save alongside. */
export async function openEntry(db: Db, taskId: string, userId: string | null, now: Date, firstStart: Date | null) {
  await db.taskTimeEntry.create({ data: { taskId, userId, startedAt: now } });
  return { activeSince: now, startedAt: firstStart ?? now };
}

/** Ends the running stretch of work. Returns the Task fields to save alongside. */
export async function closeEntry(db: Db, taskId: string, now: Date, workSeconds: number) {
  const open = await db.taskTimeEntry.findMany({ where: { taskId, endedAt: null } });
  let added = 0;
  for (const e of open) {
    const seconds = Math.max(0, Math.round((now.getTime() - e.startedAt.getTime()) / 1000));
    added += seconds;
    await db.taskTimeEntry.update({ where: { id: e.id }, data: { endedAt: now, seconds } });
  }
  return { activeSince: null, workSeconds: workSeconds + added };
}

/**
 * Keeps timers right when a whole board column is moved to another status group
 * (project settings), which changes many tasks at once without going through a move.
 */
export async function syncColumnTracking(workflowStatusId: string, category: StatusCategory) {
  const now = new Date();
  const tasks = await prisma.task.findMany({
    where: { workflowStatusId, type: { not: "EPIC" } },
    select: { id: true, assigneeId: true, activeSince: true, pausedAt: true, startedAt: true, workSeconds: true },
  });
  for (const t of tasks) {
    if (category === "IN_PROGRESS") {
      if (!t.activeSince && !t.pausedAt) await prisma.task.update({ where: { id: t.id }, data: await openEntry(prisma, t.id, t.assigneeId, now, t.startedAt) });
    } else if (t.activeSince || t.pausedAt) {
      await prisma.task.update({ where: { id: t.id }, data: { ...(await closeEntry(prisma, t.id, now, t.workSeconds)), pausedAt: null } });
    }
  }
}
