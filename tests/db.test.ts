import { beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Runs against a real PostgreSQL when TEST_DATABASE_URL is set (migrations already applied):
 *   DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy && TEST_DATABASE_URL=... npx vitest run tests/db.test.ts
 */
vi.mock("@/lib/session", () => {
  class Forbidden extends Error {
    constructor(message = "You do not have permission to do that.") {
      super(message);
    }
  }
  return { Forbidden };
});

const url = process.env.TEST_DATABASE_URL;
if (url) {
  process.env.DATABASE_URL = url;
  process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret";
}

describe.skipIf(!url)("work limits and timer (database)", () => {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  let prisma: any, svc: any, settings: any, ctx: any, asha: string, ben: string;
  const perms = { "tasks:view": "all", "tasks:create": "all", "tasks:edit": "all", "tasks:delete": "all" };

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db"));
    svc = await import("@/lib/task-service");
    settings = await import("@/lib/settings");
    const tag = Date.now().toString(36);
    const org = await prisma.organization.create({ data: { name: "Test", slug: `t-${tag}` } });
    const mk = (name: string) => prisma.user.create({ data: { name, email: `${name}-${tag}@example.test`, isDemo: true } });
    asha = (await mk("asha")).id;
    ben = (await mk("ben")).id;
    ctx = { user: { id: ben, name: "Ben", email: "ben@example.test" }, orgId: org.id, perms, actor: { userId: ben, perms, memberProjectIds: [] } };
    await settings.saveSettings("work", { maxInProgress: 1, maxPaused: 2 });
  });

  const make = (title: string, assigneeId = asha) => svc.createTask(ctx, { title, assigneeId });
  const fresh = (id: string) => prisma.task.findUnique({ where: { id }, include: { timeEntries: true } });

  it("allows one task in progress and refuses a second", async () => {
    const a = await make("A");
    const b = await make("B");
    await svc.updateTask(ctx, a.id, { statusCategory: "IN_PROGRESS" });
    const ta = await fresh(a.id);
    expect(ta.activeSince).not.toBeNull();
    expect(ta.startedAt).not.toBeNull();
    expect(ta.timeEntries).toHaveLength(1);
    await expect(svc.updateTask(ctx, b.id, { statusCategory: "IN_PROGRESS" })).rejects.toThrow(/cannot be moved to in progress.*asha already has 1 task in progress.*"A"/s);
    expect((await fresh(b.id)).statusCategory).toBe("TODO");

    // pausing A frees the slot
    await svc.updateTask(ctx, a.id, { paused: true });
    const paused = await fresh(a.id);
    expect(paused.pausedAt).not.toBeNull();
    expect(paused.activeSince).toBeNull();
    expect(paused.pauseCount).toBe(1);
    expect(paused.timeEntries[0].endedAt).not.toBeNull();
    await svc.updateTask(ctx, b.id, { statusCategory: "IN_PROGRESS" });

    // resuming A is refused while B is in progress
    await expect(svc.updateTask(ctx, a.id, { paused: false })).rejects.toThrow(/cannot be moved to in progress/);

    // pause limit: A paused, pause B (2), then C cannot be paused
    await svc.updateTask(ctx, b.id, { paused: true });
    const c = await make("C");
    await svc.updateTask(ctx, c.id, { statusCategory: "IN_PROGRESS" });
    await expect(svc.updateTask(ctx, c.id, { paused: true })).rejects.toThrow(/cannot be paused.*2 tasks on pause.*move one back to To do/s);

    // moving a paused task back to To do frees a pause slot
    await svc.updateTask(ctx, b.id, { statusCategory: "TODO" });
    expect((await fresh(b.id)).pausedAt).toBeNull();
    await svc.updateTask(ctx, c.id, { paused: true });

    // completing records the time and closes the timer
    await svc.updateTask(ctx, a.id, { paused: false });
    await new Promise((r) => setTimeout(r, 1100));
    await svc.updateTask(ctx, a.id, { statusCategory: "DONE" });
    const doneA = await fresh(a.id);
    expect(doneA.completedAt).not.toBeNull();
    expect(doneA.activeSince).toBeNull();
    expect(doneA.workSeconds).toBeGreaterThanOrEqual(1);
    expect(doneA.resolution).toBe("DONE");
    expect(doneA.timeEntries.every((e: any) => e.endedAt)).toBe(true);
    expect(doneA.timeEntries.reduce((n: number, e: any) => n + e.seconds, 0)).toBe(doneA.workSeconds);
  });

  it("checks the limit of the person receiving a reassigned task, and other people are unaffected", async () => {
    const mine = await make("Ben's", ben);
    await svc.updateTask(ctx, mine.id, { statusCategory: "IN_PROGRESS" }); // Ben has none in progress: fine
    const ashas = await make("Asha's next");
    await svc.updateTask(ctx, ashas.id, { statusCategory: "IN_PROGRESS" });
    await expect(svc.updateTask(ctx, ashas.id, { assigneeId: ben })).rejects.toThrow(/You already have 1 task in progress/);
  });

  it("respects changed limits, and 0 switches a limit off", async () => {
    await settings.saveSettings("work", { maxInProgress: 0, maxPaused: 0 });
    const x = await make("X");
    await svc.updateTask(ctx, x.id, { statusCategory: "IN_PROGRESS" });
    await settings.saveSettings("work", { maxInProgress: 1, maxPaused: 2 });
  });

  it("stores the new Jira fields", async () => {
    const t = await make("Fields");
    await svc.updateTask(ctx, t.id, { labels: ["diwali", "Diwali", "needs copy"], estimateMinutes: 150, startDate: new Date("2026-12-20T00:00:00Z"), reporterId: asha });
    const row = await fresh(t.id);
    expect(row.labels).toEqual(["diwali", "needs-copy"]);
    expect(row.estimateMinutes).toBe(150);
    const detail = await svc.getTaskDetail(ctx, t.id);
    expect(detail.task.labels).toEqual(["diwali", "needs-copy"]);
    expect(detail.task.spentMinutes).toBe(0);
    expect(detail.relations).toEqual([]);
  });
});
