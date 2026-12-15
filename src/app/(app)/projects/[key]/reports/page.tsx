import Link from "next/link";
import type { ReactNode } from "react";
import { BurndownChart, VelocityChart } from "@/components/project/charts";
import { SprintBadge } from "@/components/ui/badges";
import { Card, EmptyState, PageHeader, SectionTitle, buttonClass } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { prisma } from "@/lib/db";
import { dayKey, fmtDate } from "@/lib/format";
import { SPRINT_STATE, STATUS, type Tone } from "@/lib/help";
import { loadProject } from "@/lib/project-service";
import { getSettings } from "@/lib/settings";
import { averageVelocity, burndownSeries, sumPoints } from "@/lib/sprint-math";

export const metadata = { title: "Project reports" };

const num = (n: number) => String(Math.round(n * 10) / 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

function Stat({ label, value, note, tone, help }: { label: string; value: ReactNode; note: string; tone: Tone; help: string }) {
  return (
    <Card tone={tone}>
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold opacity-80">
        {label}
        <InfoTip help={help} className="!text-current opacity-60 hover:opacity-100" label={`About ${label}`} />
      </div>
      <div className="font-display mt-2 text-[34px] font-semibold leading-none tabular-nums">{value}</div>
      <div className="mt-2 text-[12px] opacity-75">{note}</div>
    </Card>
  );
}

export default async function ProjectReportsPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { ctx, project, canView } = await loadProject(key);
  if (!canView) return null;

  const base = { organizationId: ctx.orgId, projectId: project.id, type: { not: "EPIC" as const } };
  const [sprints, byStatus, unestimated, locale] = await Promise.all([
    prisma.sprint.findMany({ where: { projectId: project.id }, include: { snapshots: { orderBy: { day: "asc" } } }, orderBy: { createdAt: "asc" } }),
    prisma.task.groupBy({ by: ["statusCategory"], where: base, _count: { _all: true } }),
    prisma.task.count({ where: { ...base, statusCategory: { not: "DONE" }, storyPoints: null } }),
    getSettings("locale"),
  ]);
  const today = dayKey(new Date(), locale.timezone);

  const count = (c: string) => byStatus.find((r) => r.statusCategory === c)?._count._all ?? 0;
  const totalTasks = count("TODO") + count("IN_PROGRESS") + count("DONE");
  const share = (n: number) => (totalTasks ? `${Math.round((n / totalTasks) * 100)}% of ${totalTasks} tasks` : "No tasks yet");

  const active = sprints.find((s) => s.state === "ACTIVE") ?? null;
  const completed = sprints.filter((s) => s.state === "COMPLETED").sort((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0));
  const focus = active ?? completed.at(-1) ?? null;

  // Burndown for the active sprint, or the most recently completed one.
  let burndown: ReactNode = null;
  if (focus) {
    const tasks = await prisma.task.findMany({ where: { sprintId: focus.id, type: { not: "EPIC" } }, select: { storyPoints: true, statusCategory: true } });
    const isActive = focus.state === "ACTIVE";
    const liveTotal = sumPoints(tasks);
    const liveRemaining = sumPoints(tasks.filter((t) => t.statusCategory !== "DONE"));
    const total = Math.max(0, ...focus.snapshots.map((s) => s.totalPoints), isActive ? liveTotal : 0);
    // For the active sprint today's point uses live data, so the chart is current even before the daily job runs.
    const snapshots = isActive ? [...focus.snapshots.filter((s) => s.day !== today), { day: today, remainingPoints: liveRemaining }] : focus.snapshots;
    const remaining = isActive ? liveRemaining : (focus.snapshots.at(-1)?.remainingPoints ?? 0);
    const startDay = focus.startDate?.toISOString().slice(0, 10);
    const endDay = focus.endDate?.toISOString().slice(0, 10);
    const series = startDay && endDay ? burndownSeries(startDay, endDay, total, snapshots, today) : [];

    let summary: string;
    if (!isActive) {
      summary = `Completed on ${fmtDate(focus.completedAt, locale.timezone)}. ${num(total - remaining)} of ${num(total)} points were finished; ${num(remaining)} were not done and moved on.`;
    } else if (!endDay) {
      summary = `${num(remaining)} of ${num(total)} points remaining.`;
    } else {
      const left = daysBetween(today, endDay);
      const time = left > 0 ? `${left} day${left === 1 ? "" : "s"} left` : left === 0 ? "the sprint ends today" : `the end date passed ${-left} day${left === -1 ? "" : "s"} ago`;
      const ideal = series.find((p) => p.day === today)?.ideal;
      const gap = ideal == null ? 0 : Math.round((remaining - ideal) * 10) / 10;
      const pace = ideal == null || total === 0 ? "" : gap > 0 ? ` That is ${num(gap)} points behind the ideal pace.` : gap < 0 ? ` That is ${num(-gap)} points ahead of the ideal pace.` : " That is exactly on the ideal pace.";
      summary = `${num(remaining)} of ${num(total)} points remaining, ${time}.${pace}`;
    }

    burndown = (
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <SectionTitle className="!mb-0" help="burndown" legends={[{ title: "Sprint states", items: SPRINT_STATE }]}>
            Burndown
          </SectionTitle>
          <span className="text-[13px] font-medium">{focus.name}</span>
          <SprintBadge value={focus.state} />
          {startDay && endDay && (
            <span className="text-[12.5px] text-muted">
              {fmtDate(focus.startDate, "UTC")} - {fmtDate(focus.endDate, "UTC")}
            </span>
          )}
        </div>
        {series.length ? (
          <BurndownChart data={series} label={`Burndown chart for ${focus.name}. ${summary}`} />
        ) : (
          <p className="rounded-2xl bg-bg px-4 py-6 text-center text-[13px] text-muted">This sprint has no start and end date, so a burndown cannot be drawn. Edit the sprint from the backlog to add dates.</p>
        )}
        <p className="mt-3 text-[13px]">{summary}</p>
        {total === 0 && <p className="mt-1 text-[12.5px] text-muted">No task in this sprint has story points, so the lines stay at zero. Open a task and fill in “Story points” to make this chart useful.</p>}
      </Card>
    );
  }

  // Velocity: points of done tasks in each completed sprint.
  const doneBySprint = completed.length
    ? await prisma.task.groupBy({
        by: ["sprintId"],
        where: { sprintId: { in: completed.map((s) => s.id) }, statusCategory: "DONE", type: { not: "EPIC" } },
        _sum: { storyPoints: true },
      })
    : [];
  const velocity = completed.map((s) => ({ name: s.name, points: doneBySprint.find((r) => r.sprintId === s.id)?._sum.storyPoints ?? 0 }));
  const average = averageVelocity(velocity.map((v) => v.points));

  return (
    <>
      <PageHeader
        title="Reports"
        help="projectReports"
        legends={[
          { title: "Status groups", items: STATUS },
          { title: "Sprint states", items: SPRINT_STATE },
        ]}
        subtitle="Numbers cover every task in this project. Campaigns and epics are not counted as tasks."
      />

      <section aria-label="Task counts" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={STATUS.TODO!.label} value={count("TODO")} note={share(count("TODO"))} tone={STATUS.TODO!.tone} help={`Tasks in a column of the “To do” group. ${STATUS.TODO!.help}`} />
        <Stat
          label={STATUS.IN_PROGRESS!.label}
          value={count("IN_PROGRESS")}
          note={share(count("IN_PROGRESS"))}
          tone={STATUS.IN_PROGRESS!.tone}
          help={`Tasks in a column of the “In progress” group. ${STATUS.IN_PROGRESS!.help}`}
        />
        <Stat label={STATUS.DONE!.label} value={count("DONE")} note={share(count("DONE"))} tone={STATUS.DONE!.tone} help={`Tasks in a column of the “Done” group. ${STATUS.DONE!.help}`} />
        <Stat
          label="Unestimated"
          value={unestimated}
          note={unestimated ? "open tasks without story points" : "every open task has points"}
          tone="butter"
          help="Open tasks with no story points. They count as zero in burndown and velocity, so estimate them before planning a sprint."
        />
      </section>

      {!sprints.length ? (
        <EmptyState
          title="No sprints yet"
          action={
            <Link href={`/projects/${project.key}/backlog`} className={buttonClass("primary")}>
              Go to the backlog
            </Link>
          }
        >
          Burndown and velocity are drawn from sprints. A sprint is a fixed period in which the team commits to a set of tasks. Create one in the backlog, drag tasks into it and start it - the charts appear here.
        </EmptyState>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {burndown ?? (
            <Card>
              <SectionTitle help="burndown">Burndown</SectionTitle>
              <p className="rounded-2xl bg-bg px-4 py-6 text-center text-[13px] text-muted">No sprint has been started yet. Start a planned sprint from the backlog to see how its work burns down day by day.</p>
            </Card>
          )}

          <Card>
            <SectionTitle help="velocity">Velocity</SectionTitle>
            {velocity.length ? (
              <>
                <VelocityChart data={velocity} average={average} label={`Velocity chart. Average ${average} points per sprint over ${velocity.length} completed sprint${velocity.length === 1 ? "" : "s"}.`} />
                <p className="mt-3 text-[13px]">
                  Average velocity: <span className="font-semibold tabular-nums">{average}</span> points per sprint over {velocity.length} completed sprint{velocity.length === 1 ? "" : "s"}.
                </p>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
                  {velocity.map((v, i) => (
                    <li key={completed[i]!.id}>
                      {v.name}: <span className="font-semibold tabular-nums text-ink">{num(v.points)}</span> pts
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="rounded-2xl bg-bg px-4 py-6 text-center text-[13px] text-muted">No sprint has been completed yet. Velocity appears after the first sprint is completed, and shows how many story points the team finishes per sprint.</p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
