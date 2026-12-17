import { prisma } from "./db";
import { dayKey } from "./format";
import { processOutbox } from "./mailer";
import { notify } from "./notify";
import { getSettings } from "./settings";
import { sumPoints } from "./sprint-math";

/** Deadline reminders: tasks due soon and tasks that are overdue. At most one of each per task per day. */
export async function runReminders() {
  const [{ daysBefore, notifyOverdue }, { timezone }] = await Promise.all([getSettings("reminders"), getSettings("locale")]);
  const today = dayKey(new Date(), timezone);
  const start = new Date(`${today}T00:00:00.000Z`);
  const soonEnd = new Date(start);
  soonEnd.setUTCDate(soonEnd.getUTCDate() + Math.max(0, Number(daysBefore) || 0));

  const tasks = await prisma.task.findMany({
    where: { statusCategory: { not: "DONE" }, assigneeId: { not: null }, dueDate: { not: null, lte: soonEnd }, type: { not: "EPIC" } },
    select: { id: true, title: true, dueDate: true, assigneeId: true, organizationId: true },
  });
  const already = new Set(
    (await prisma.notification.findMany({ where: { createdAt: { gte: new Date(Date.now() - 20 * 3600 * 1000) }, title: { startsWith: "Reminder:" } }, select: { userId: true, link: true } })).map(
      (n) => `${n.userId}|${n.link}`,
    ),
  );
  let dueSoon = 0;
  let overdue = 0;
  for (const t of tasks) {
    const link = `/tasks?open=${t.id}`;
    if (already.has(`${t.assigneeId}|${link}`)) continue;
    const due = t.dueDate!.toISOString().slice(0, 10);
    const late = due < today;
    if (late && !notifyOverdue) continue;
    await notify([t.assigneeId], {
      kind: "reminder",
      title: late ? `Reminder: overdue - ${t.title}` : `Reminder: due ${due === today ? "today" : due} - ${t.title}`,
      body: late ? `This task was due on ${due} and is not done.` : `This task is due on ${due}.`,
      link,
      orgId: t.organizationId,
      dedupeKey: `reminder:${t.id}:${today}`,
    });
    if (late) overdue++;
    else dueSoon++;
  }
  return { dueSoon, overdue };
}

/** Records today's remaining story points for every active sprint (feeds the burndown chart). */
export async function runSnapshots() {
  const { timezone } = await getSettings("locale");
  const today = dayKey(new Date(), timezone);
  const sprints = await prisma.sprint.findMany({ where: { state: "ACTIVE" }, include: { tasks: { select: { storyPoints: true, statusCategory: true, type: true } } } });
  for (const s of sprints) await snapshotSprint(s.id, today);
  return { sprints: sprints.length };
}

export async function snapshotSprint(sprintId: string, day?: string) {
  const { timezone } = await getSettings("locale");
  const d = day ?? dayKey(new Date(), timezone);
  const tasks = await prisma.task.findMany({ where: { sprintId, type: { not: "EPIC" } }, select: { storyPoints: true, statusCategory: true } });
  const totalPoints = sumPoints(tasks);
  const remainingPoints = sumPoints(tasks.filter((t) => t.statusCategory !== "DONE"));
  await prisma.sprintSnapshot.upsert({
    where: { sprintId_day: { sprintId, day: d } },
    create: { sprintId, day: d, totalPoints, remainingPoints },
    update: { totalPoints, remainingPoints },
  });
}

export async function runJob(name: string) {
  if (name === "reminders") return runReminders();
  if (name === "snapshots") return runSnapshots();
  if (name === "outbox") return processOutbox();
  throw new Error(`Unknown job "${name}". Use reminders, snapshots or outbox.`);
}
