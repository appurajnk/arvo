import { Download } from "lucide-react";
import { Avatar, Bar, Card, EmptyState, PageHeader, SectionTitle, TableWrap, Th, buttonClass } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/format";
import { CHANNEL_KIND, PRIORITY, STATUS, type Tone } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "Reports" };

function tally<T>(items: T[], key: (t: T) => string | null): [string, number][] {
  const m = new Map<string, number>();
  for (const i of items) {
    const k = key(i) ?? "None";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function Bars({ rows, tone, total }: { rows: [string, number, Tone?][]; tone: Tone; total: number }) {
  if (!rows.length) return <p className="text-muted">No data yet.</p>;
  return (
    <ul className="space-y-3">
      {rows.map(([label, n, t]) => (
        <li key={label} className="grid grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-3">
          <span className="truncate font-medium">{label}</span>
          <Bar value={n} max={total} tone={t ?? tone} />
          <span className="w-16 text-right text-[12.5px] tabular-nums text-muted">
            {n} · {total ? Math.round((n / total) * 100) : 0}%
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function ReportsPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "reports", "view")) return <EmptyState title="No access">Your current role cannot view reports.</EmptyState>;
  const { timezone } = await getSettings("locale");
  const tasks = await listTasks(ctx, { type: { not: "EPIC" } });
  const today = dayKey(new Date(), timezone);
  const total = tasks.length;
  const late = (t: (typeof tasks)[number]) => t.statusCategory !== "DONE" && Boolean(t.dueDate) && t.dueDate!.slice(0, 10) < today;

  const channels = await prisma.channel.findMany({ where: { organizationId: ctx.orgId }, select: { name: true, kind: true } });
  const kindOf = new Map(channels.map((c) => [c.name, c.kind]));

  const people = new Map<string, { name: string; total: number; done: number; progress: number; late: number; points: number }>();
  for (const t of tasks) {
    if (!t.assigneeId) continue;
    const p = people.get(t.assigneeId) ?? { name: t.assigneeName ?? "", total: 0, done: 0, progress: 0, late: 0, points: 0 };
    p.total++;
    if (t.statusCategory === "DONE") {
      p.done++;
      p.points += t.storyPoints ?? 0;
    }
    if (t.statusCategory === "IN_PROGRESS") p.progress++;
    if (late(t)) p.late++;
    people.set(t.assigneeId, p);
  }
  const team = [...people.values()].sort((a, b) => b.total - a.total);

  const digital = tasks.filter((t) => t.channelName && kindOf.get(t.channelName) === "DIGITAL").length;
  const offline = tasks.filter((t) => t.channelName && kindOf.get(t.channelName) === "OFFLINE").length;

  return (
    <>
      <PageHeader title="Reports" help="reports" subtitle={`Built from the ${total} task${total === 1 ? "" : "s"} your role can see. Campaigns themselves are not counted, only the tasks inside them.`}>
        <a href="/api/export/tasks" className={buttonClass("soft")} title="Download every task you can see as a spreadsheet file">
          <Download size={15} aria-hidden /> Export tasks CSV
        </a>
      </PageHeader>

      {!total ? (
        <EmptyState title="Nothing to report yet">Reports fill in as tasks are created and completed.</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section>
              <SectionTitle help="How many tasks are in each status group." legends={[{ title: "Status groups", items: STATUS }]}>
                Tasks by status
              </SectionTitle>
              <Card>
                <Bars tone="sky" total={total} rows={(["TODO", "IN_PROGRESS", "DONE"] as const).map((s) => [STATUS[s]!.label, tasks.filter((t) => t.statusCategory === s).length, STATUS[s]!.tone])} />
                <p className="mt-4 text-[12.5px] text-muted">
                  <b className="text-ink tabular-nums">{tasks.filter(late).length}</b> unfinished task(s) are past their deadline.
                </p>
              </Card>
            </section>

            <section>
              <SectionTitle help="Open and finished tasks split by urgency." legends={[{ title: "Priorities", items: PRIORITY }]}>
                Tasks by priority
              </SectionTitle>
              <Card>
                <Bars tone="peach" total={total} rows={(["URGENT", "HIGH", "MEDIUM", "LOW"] as const).map((p) => [PRIORITY[p]!.label, tasks.filter((t) => t.priority === p).length, PRIORITY[p]!.tone])} />
              </Card>
            </section>

            <section>
              <SectionTitle help="Where the promotional work appears. Digital and offline channels are totalled separately below the bars." legends={[{ title: "Channel kinds", items: CHANNEL_KIND }]}>
                Work by channel
              </SectionTitle>
              <Card>
                <Bars tone="lilac" total={total} rows={tally(tasks, (t) => t.channelName).map(([label, n]) => [label === "None" ? "No channel" : label, n, kindOf.get(label) === "OFFLINE" ? "peach" : kindOf.get(label) === "DIGITAL" ? "sky" : "sand"])} />
                <p className="mt-4 text-[12.5px] text-muted">
                  Digital: <b className="text-ink tabular-nums">{digital}</b> · Offline: <b className="text-ink tabular-nums">{offline}</b> · No channel: <b className="text-ink tabular-nums">{total - digital - offline}</b>
                </p>
              </Card>
            </section>

            <section>
              <SectionTitle help="How the work is spread across client brands.">Work by client brand</SectionTitle>
              <Card>
                <Bars tone="mint" total={total} rows={tally(tasks, (t) => t.clientName).map(([label, n]) => [label === "None" ? "Internal / no brand" : label, n])} />
              </Card>
            </section>
          </div>

          <section className="mt-6">
            <SectionTitle help="One row per person with assigned tasks. Completion is done tasks divided by all tasks assigned to them.">Delivery by person</SectionTitle>
            <TableWrap>
              <table className="w-full border-separate border-spacing-0 text-[13px]">
                <thead>
                  <tr>
                    <Th>Person</Th>
                    <Th help="All tasks assigned to this person.">Assigned</Th>
                    <Th help="Tasks someone is currently working on.">In progress</Th>
                    <Th help="Finished tasks.">Done</Th>
                    <Th help="metricOverdue">Overdue</Th>
                    <Th help="Story points of their finished tasks. Only tasks with an estimate count.">Points done</Th>
                    <Th help="Done divided by assigned.">Completion</Th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((p) => (
                    <tr key={p.name} className="[&>td]:px-3 [&>td]:py-2.5">
                      <td>
                        <span className="flex items-center gap-2 font-medium">
                          <Avatar name={p.name} /> {p.name}
                        </span>
                      </td>
                      <td className="tabular-nums">{p.total}</td>
                      <td className="tabular-nums">{p.progress}</td>
                      <td className="tabular-nums">{p.done}</td>
                      <td className="tabular-nums">{p.late ? <span className="tone-rose rounded-full px-2 py-0.5 font-semibold">{p.late}</span> : 0}</td>
                      <td className="tabular-nums">{p.points}</td>
                      <td>
                        <div className="flex min-w-[120px] items-center gap-2">
                          <Bar value={p.done} max={p.total} tone="mint" />
                          <span className="w-9 text-right tabular-nums text-muted">{Math.round((p.done / p.total) * 100)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!team.length && (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-faint">
                        No tasks are assigned to anyone yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableWrap>
            <p className="mt-3 text-[12.5px] text-faint">Sprint burndown and velocity are under each project&apos;s Reports tab.</p>
          </section>
        </>
      )}
    </>
  );
}
