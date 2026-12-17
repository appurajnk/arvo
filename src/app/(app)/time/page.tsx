import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { Avatar, Badge, Bar, Card, EmptyState, Metric, PageHeader, SectionTitle, TableWrap, Th, buttonClass } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { fmtClock, fmtDate, fmtDuration, taskKey } from "@/lib/format";
import { PRIORITY, TASK_TYPE, type Tone } from "@/lib/help";
import { can, taskViewWhere } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { average, getWorkLimits, median, trackedSeconds } from "@/lib/work-tracking";

export const metadata = { title: "Time analytics" };

const PERIODS = [
  [7, "Last 7 days"],
  [30, "Last 30 days"],
  [90, "Last 90 days"],
  [0, "All time"],
] as const;

type Group = { label: string; seconds: number[]; tone?: Tone };

function AvgBars({ groups, tone }: { groups: Group[]; tone: Tone }) {
  const rows = groups.filter((g) => g.seconds.length).map((g) => ({ ...g, avg: average(g.seconds) }));
  rows.sort((a, b) => b.avg - a.avg);
  const max = Math.max(1, ...rows.map((r) => r.avg));
  if (!rows.length) return <p className="text-muted">No completed, timed tasks in this period.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,130px)_1fr_auto] items-center gap-3">
          <span className="truncate font-medium">{r.label}</span>
          <Bar value={r.avg} max={max} tone={r.tone ?? tone} />
          <span className="w-28 text-right text-[12.5px] tabular-nums text-muted">
            {fmtClock(r.avg)} · {r.seconds.length} task{r.seconds.length === 1 ? "" : "s"}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function TimeAnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const ctx = await requireMember();
  if (!can(ctx.perms, "reports", "view")) return <EmptyState title="No access">Your current role cannot view reports.</EmptyState>;
  const scope = taskViewWhere(ctx.actor);
  if (!scope) return <EmptyState title="No access">Your current role cannot view tasks, so there is nothing to analyse.</EmptyState>;

  const requested = Number((await searchParams).days ?? 30);
  const days = PERIODS.some(([d]) => d === requested) ? requested : 30;
  const now = new Date();
  const from = days ? new Date(now.getTime() - days * 86_400_000) : new Date(0);
  const visible: Prisma.TaskWhereInput = { AND: [{ organizationId: ctx.orgId, type: { not: "EPIC" } }, scope as Prisma.TaskWhereInput] };

  const [{ timezone }, limits, tasks, entries, people] = await Promise.all([
    getSettings("locale"),
    getWorkLimits(),
    prisma.task.findMany({
      where: { AND: [visible, { OR: [{ statusCategory: "IN_PROGRESS" }, { statusCategory: "DONE", completedAt: { gte: from }, startedAt: { not: null } }] }] },
      select: {
        id: true, title: true, number: true, type: true, priority: true, statusCategory: true, assigneeId: true, storyPoints: true, estimateMinutes: true,
        startedAt: true, completedAt: true, pausedAt: true, activeSince: true, workSeconds: true, pauseCount: true,
        project: { select: { key: true } }, client: { select: { name: true } }, channel: { select: { name: true } }, assignee: { select: { name: true } },
      },
      orderBy: { completedAt: "desc" },
      take: 5000,
    }),
    prisma.taskTimeEntry.findMany({
      where: { task: visible, userId: { not: null }, OR: [{ endedAt: null }, { endedAt: { gte: from } }] },
      select: { userId: true, startedAt: true, endedAt: true },
      take: 20000,
    }),
    prisma.user.findMany({ where: { active: true, memberships: { some: { organizationId: ctx.orgId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const done = tasks.filter((t) => t.statusCategory === "DONE" && t.workSeconds > 0);
  const open = tasks.filter((t) => t.statusCategory === "IN_PROGRESS");
  const times = done.map((t) => t.workSeconds);
  const elapsed = (t: (typeof done)[number]) => Math.max(0, Math.round((t.completedAt!.getTime() - t.startedAt!.getTime()) / 1000));
  const estimated = done.filter((t) => t.estimateMinutes);
  const within = estimated.filter((t) => t.workSeconds <= t.estimateMinutes! * 60).length;

  // Time each person actually had a timer running inside the period.
  const worked = new Map<string, number>();
  for (const e of entries) {
    const start = Math.max(e.startedAt.getTime(), from.getTime());
    const end = (e.endedAt ?? now).getTime();
    if (end > start) worked.set(e.userId!, (worked.get(e.userId!) ?? 0) + Math.round((end - start) / 1000));
  }
  const totalWorked = [...worked.values()].reduce((a, b) => a + b, 0);

  const rows = people
    .map((p) => {
      const mine = done.filter((t) => t.assigneeId === p.id);
      const secs = mine.map((t) => t.workSeconds);
      const est = mine.filter((t) => t.estimateMinutes);
      const points = mine.reduce((n, t) => n + (t.storyPoints ?? 0), 0);
      const pointSecs = mine.filter((t) => t.storyPoints).reduce((n, t) => n + t.workSeconds, 0);
      return {
        ...p,
        active: open.filter((t) => t.assigneeId === p.id && !t.pausedAt),
        paused: open.filter((t) => t.assigneeId === p.id && t.pausedAt).length,
        count: mine.length,
        worked: worked.get(p.id) ?? 0,
        avg: average(secs),
        med: median(secs),
        fastest: secs.length ? Math.min(...secs) : 0,
        slowest: secs.length ? Math.max(...secs) : 0,
        avgElapsed: average(mine.map(elapsed)),
        pauses: average(mine.map((t) => t.pauseCount)),
        perPoint: points ? pointSecs / points : 0,
        estimateUse: est.length ? Math.round((est.reduce((n, t) => n + t.workSeconds, 0) / est.reduce((n, t) => n + t.estimateMinutes! * 60, 0)) * 100) : null,
      };
    })
    .filter((r) => r.count || r.worked || r.active.length || r.paused);
  const maxAvg = Math.max(1, ...rows.map((r) => r.avg));
  const idle = people.filter((p) => !open.some((t) => t.assigneeId === p.id && !t.pausedAt));

  const groupBy = (key: (t: (typeof done)[number]) => string, tone?: (label: string) => Tone | undefined): Group[] => {
    const m = new Map<string, number[]>();
    for (const t of done) m.set(key(t), [...(m.get(key(t)) ?? []), t.workSeconds]);
    return [...m.entries()].map(([label, seconds]) => ({ label, seconds, tone: tone?.(label) }));
  };

  return (
    <>
      <PageHeader
        title="Time analytics"
        help="timeAnalytics"
        subtitle={`Measured by the automatic timer. Limits in force: ${limits.maxInProgress || "no limit on"} in progress and ${limits.maxPaused || "no limit on"} paused per person.`}
      >
        {PERIODS.map(([d, label]) => (
          <Link key={d} href={`/time?days=${d}`} aria-current={d === days ? "page" : undefined} className={buttonClass(d === days ? "primary" : "soft", "sm")}>
            {label}
          </Link>
        ))}
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric tone="mint" label="Tasks completed" value={done.length} note="with a recorded time" help="Tasks finished in this period that passed through in progress, so their time was recorded." />
        <Metric tone="sky" label="Average time per task" value={fmtClock(average(times))} help="Total time taken divided by the number of completed tasks. Time on pause is left out." />
        <Metric tone="lilac" label="Typical (median) time" value={fmtClock(median(times))} help="Half the tasks took less than this and half took more. Less distorted by one very long task than the average." />
        <Metric tone="peach" label="Total time worked" value={fmtClock(totalWorked)} help="All the time timers were running in this period, across everyone, including tasks not finished yet." />
        <Metric
          tone="butter"
          label="Within estimate"
          value={estimated.length ? `${Math.round((within / estimated.length) * 100)}%` : "-"}
          note={estimated.length ? `${within} of ${estimated.length} estimated tasks` : "no estimated tasks"}
          help="Of the completed tasks that had an estimate, the share finished in the estimated time or less."
        />
      </div>

      <section className="mt-6">
        <SectionTitle help="What each person's timer is running on at this moment. People with nothing in progress are listed as free.">Right now</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows
            .filter((r) => r.active.length)
            .map((r) => (
              <Card key={r.id} tone="sky">
                <div className="flex items-center gap-2 font-semibold">
                  <Avatar name={r.name} /> {r.name}
                  {r.paused > 0 && <Badge tone="butter" className="ml-auto">{r.paused} paused</Badge>}
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px]">
                  {r.active.map((t) => (
                    <li key={t.id} className="flex items-baseline gap-2">
                      <Link href={`/tasks?open=${t.id}`} className="min-w-0 flex-1 truncate hover:underline">
                        {taskKey(t.project?.key, t.number) && <span className="mr-1.5 tabular-nums opacity-70">{taskKey(t.project?.key, t.number)}</span>}
                        {t.title}
                      </Link>
                      <span className="shrink-0 font-semibold tabular-nums">{fmtClock(trackedSeconds(t, now.getTime()))}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          <Card>
            <p className="font-semibold">Free ({idle.length})</p>
            <p className="mt-1.5 text-[13px] text-muted">{idle.length ? idle.map((p) => p.name).join(", ") : "Everyone has a task in progress."}</p>
          </Card>
        </div>
      </section>

      <section className="mt-6">
        <SectionTitle help="One row per person. Task figures cover tasks they completed in the period; 'Time worked' covers all the time their timer ran, finished or not.">By employee</SectionTitle>
        <TableWrap>
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr>
                <Th>Person</Th>
                <Th help="Tasks they finished in the period that have a recorded time.">Completed</Th>
                <Th help="All the time their timer was running in the period.">Time worked</Th>
                <Th help="Average time taken per completed task, leaving out pauses. The bar compares people.">Average per task</Th>
                <Th help="Half their tasks took less than this.">Median</Th>
                <Th help="Their quickest and longest completed task.">Fastest / slowest</Th>
                <Th help="Average clock time from first starting a task to finishing it, including time on pause. A big gap from 'Average per task' means work sits paused for long.">Start to done</Th>
                <Th help="Average number of times a task was paused before it was finished.">Pauses per task</Th>
                <Th help="Time taken per story point, on tasks that have points.">Per point</Th>
                <Th help="Time taken as a share of the estimate, on tasks that have one. Over 100% means work takes longer than estimated.">Of estimate</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="[&>td]:px-3 [&>td]:py-2.5">
                  <td>
                    <span className="flex items-center gap-2 font-medium whitespace-nowrap">
                      <Avatar name={r.name} /> {r.name}
                    </span>
                  </td>
                  <td className="tabular-nums">{r.count}</td>
                  <td className="tabular-nums">{fmtClock(r.worked)}</td>
                  <td>
                    <div className="flex min-w-[150px] items-center gap-2">
                      <Bar value={r.avg} max={maxAvg} tone="sky" />
                      <span className="w-16 shrink-0 text-right tabular-nums">{r.count ? fmtClock(r.avg) : "-"}</span>
                    </div>
                  </td>
                  <td className="tabular-nums">{r.count ? fmtClock(r.med) : "-"}</td>
                  <td className="tabular-nums whitespace-nowrap">{r.count ? `${fmtClock(r.fastest)} / ${fmtClock(r.slowest)}` : "-"}</td>
                  <td className="tabular-nums">{r.count ? fmtClock(r.avgElapsed) : "-"}</td>
                  <td className="tabular-nums">{r.count ? r.pauses.toFixed(1) : "-"}</td>
                  <td className="tabular-nums">{r.perPoint ? fmtClock(r.perPoint) : "-"}</td>
                  <td className="tabular-nums">{r.estimateUse === null ? "-" : <span className={r.estimateUse > 100 ? "tone-rose rounded-full px-2 py-0.5 font-semibold" : ""}>{r.estimateUse}%</span>}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-faint">
                    No timed work yet. Times appear once tasks are moved into in progress and then completed.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableWrap>
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section>
          <SectionTitle help="Average time taken per completed task, by kind of work." legends={[{ title: "Task types", items: TASK_TYPE }]}>
            Average time by task type
          </SectionTitle>
          <Card>
            <AvgBars tone="sky" groups={groupBy((t) => TASK_TYPE[t.type]?.label ?? t.type)} />
          </Card>
        </section>
        <section>
          <SectionTitle help="Average time taken per completed task, by urgency. Shows whether urgent work is really turned around faster." legends={[{ title: "Priorities", items: PRIORITY }]}>
            Average time by priority
          </SectionTitle>
          <Card>
            <AvgBars tone="peach" groups={groupBy((t) => PRIORITY[t.priority]?.label ?? t.priority)} />
          </Card>
        </section>
        <section>
          <SectionTitle help="Average time taken per completed task for each client brand. Useful for pricing and for spotting brands whose work runs long.">Average time by client brand</SectionTitle>
          <Card>
            <AvgBars tone="mint" groups={groupBy((t) => t.client?.name ?? "Internal / no brand")} />
          </Card>
        </section>
        <section>
          <SectionTitle help="Average time taken per completed task for each channel, for example Social Media against Outdoor / Print.">Average time by channel</SectionTitle>
          <Card>
            <AvgBars tone="lilac" groups={groupBy((t) => t.channel?.name ?? "No channel")} />
          </Card>
        </section>
      </div>

      <section className="mt-6">
        <SectionTitle help="Every task completed in the period with a recorded time, newest first (up to 200). Click a title to open the task.">By task</SectionTitle>
        <TableWrap>
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr>
                <Th>Task</Th>
                <Th>Done by</Th>
                <Th help="When the task first entered in progress.">Started</Th>
                <Th help="When it was moved to done.">Completed</Th>
                <Th help="Time the timer ran: start to done, leaving out pauses.">Time taken</Th>
                <Th help="Clock time from start to done, including pauses.">Start to done</Th>
                <Th help="Clock time the task spent paused or out of in progress between start and done.">On pause</Th>
                <Th help="How many times it was paused.">Pauses</Th>
                <Th help="The estimate entered on the task, and how the time taken compares. Estimates use working time (a day is 8 hours).">Estimate</Th>
              </tr>
            </thead>
            <tbody>
              {done.slice(0, 200).map((t) => {
                const over = t.estimateMinutes ? t.workSeconds - t.estimateMinutes * 60 : 0;
                return (
                  <tr key={t.id} className="[&>td]:px-3 [&>td]:py-2.5">
                    <td className="max-w-[320px]">
                      <Link href={`/tasks?open=${t.id}`} className="block truncate font-medium hover:underline">
                        {taskKey(t.project?.key, t.number) && <span className="mr-1.5 tabular-nums text-muted">{taskKey(t.project?.key, t.number)}</span>}
                        {t.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{t.assignee?.name ?? "Unassigned"}</td>
                    <td className="tabular-nums whitespace-nowrap">{fmtDate(t.startedAt, timezone)}</td>
                    <td className="tabular-nums whitespace-nowrap">{fmtDate(t.completedAt, timezone)}</td>
                    <td className="font-semibold tabular-nums">{fmtClock(t.workSeconds)}</td>
                    <td className="tabular-nums">{fmtClock(elapsed(t))}</td>
                    <td className="tabular-nums">{fmtClock(Math.max(0, elapsed(t) - t.workSeconds))}</td>
                    <td className="tabular-nums">{t.pauseCount}</td>
                    <td className="tabular-nums whitespace-nowrap">
                      {t.estimateMinutes ? (
                        <>
                          {fmtDuration(t.estimateMinutes)}{" "}
                          <span className={over > 0 ? "tone-rose rounded-full px-2 py-0.5 font-semibold" : "text-muted"}>{over > 0 ? `+${fmtClock(over)}` : "on time"}</span>
                        </>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                );
              })}
              {!done.length && (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-faint">
                    No tasks with a recorded time were completed in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableWrap>
        <p className="mt-3 text-[12.5px] text-faint">Times are clock time while the timer ran, including nights and weekends if a task was left in progress. Pausing a task stops its timer.</p>
      </section>
    </>
  );
}
