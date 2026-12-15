import Link from "next/link";
import { Avatar, Bar, Card, EmptyState, Metric, PageHeader, SectionTitle } from "@/components/ui/core";
import { CampaignBadge } from "@/components/ui/badges";
import { TaskTable } from "@/components/task/table";
import { prisma } from "@/lib/db";
import { dayKey, fmtDate, fmtMoney } from "@/lib/format";
import { APPROVAL, CAMPAIGN_STATUS, PRIORITY, STATUS } from "@/lib/help";
import { can, projectViewWhere } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await requireMember();
  const { timezone, currency } = await getSettings("locale");
  const tasks = await listTasks(ctx, { type: { not: "EPIC" } });
  const today = dayKey(new Date(), timezone);
  const soon = new Date(`${today}T00:00:00.000Z`);
  soon.setUTCDate(soon.getUTCDate() + 3);
  const soonKey = soon.toISOString().slice(0, 10);

  const open = tasks.filter((t) => t.statusCategory !== "DONE");
  const done = tasks.length - open.length;
  const late = open.filter((t) => t.dueDate && t.dueDate.slice(0, 10) < today);
  const attention = open
    .filter((t) => t.dueDate && t.dueDate.slice(0, 10) <= soonKey)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 8);

  const load = new Map<string, { name: string; open: number; late: number }>();
  for (const t of open) {
    if (!t.assigneeId) continue;
    const row = load.get(t.assigneeId) ?? { name: t.assigneeName ?? "", open: 0, late: 0 };
    row.open++;
    if (t.dueDate && t.dueDate.slice(0, 10) < today) row.late++;
    load.set(t.assigneeId, row);
  }
  const workload = [...load.values()].sort((a, b) => b.open - a.open).slice(0, 8);
  const maxLoad = Math.max(1, ...workload.map((w) => w.open));

  const projectScope = projectViewWhere(ctx.actor);
  const campaigns =
    can(ctx.perms, "campaigns", "view") && projectScope
      ? await prisma.task.findMany({
          where: { organizationId: ctx.orgId, type: "EPIC", campaign: { isNot: null }, project: { AND: [projectScope, { archived: false }] } },
          include: { campaign: true, client: { select: { name: true } }, epicChildren: { select: { statusCategory: true } } },
          orderBy: { rank: "asc" },
          take: 6,
        })
      : [];

  return (
    <>
      <PageHeader title={`Hello, ${ctx.user.name.split(" ")[0]}`} help="dashboard" subtitle={`You are working as ${ctx.roleName} at ${ctx.orgName}.`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric tone="sky" label="Open" value={open.length} note="Not done yet" help="metricOpen" />
        <Metric tone="lilac" label="In progress" value={tasks.filter((t) => t.statusCategory === "IN_PROGRESS").length} note="Being worked on" help="metricInProgress" />
        <Metric tone="rose" label="Overdue" value={late.length} note={late.length ? "Needs attention" : "Nothing late"} help="metricOverdue" />
        <Metric tone="butter" label="Awaiting approval" value={tasks.filter((t) => t.approvalStatus === "PENDING_REVIEW").length} note="Submitted for review" help="metricApprovals" />
        <Metric tone="mint" label="Done" value={done} note={tasks.length ? `${Math.round((done / tasks.length) * 100)}% of all tasks` : "No tasks yet"} help="metricDone" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section>
          <SectionTitle help="attention" legends={[{ title: "Priorities", items: PRIORITY }, { title: "Approval states", items: APPROVAL }]}>
            Needs attention
          </SectionTitle>
          {attention.length ? (
            <TaskTable tasks={attention} bare columns={["task", "assignee", "due", "priority", "status"]} />
          ) : (
            <EmptyState title="Nothing is late or due soon">Tasks that are overdue or due in the next three days will show up here.</EmptyState>
          )}
        </section>

        <div className="space-y-6">
          <section>
            <SectionTitle help="workload">Team workload</SectionTitle>
            <Card>
              {workload.length ? (
                <ul className="space-y-3">
                  {workload.map((w) => (
                    <li key={w.name} className="grid grid-cols-[minmax(0,130px)_1fr_auto] items-center gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={w.name} />
                        <span className="truncate font-medium">{w.name}</span>
                      </span>
                      <Bar value={w.open} max={maxLoad} tone={w.late ? "rose" : "sky"} />
                      <span className="text-[12.5px] tabular-nums text-muted">
                        {w.open} open{w.late ? ` · ${w.late} late` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">No open tasks are assigned to anyone.</p>
              )}
            </Card>
          </section>

          {campaigns.length > 0 && (
            <section>
              <SectionTitle help="campaigns" legends={[{ title: "Campaign statuses", items: CAMPAIGN_STATUS }, { title: "Status groups", items: STATUS }]}>
                Campaigns
              </SectionTitle>
              <Card>
                <ul className="space-y-4">
                  {campaigns.map((c) => {
                    const total = c.epicChildren.length;
                    const finished = c.epicChildren.filter((t) => t.statusCategory === "DONE").length;
                    return (
                      <li key={c.id}>
                        <div className="flex items-center gap-2">
                          <Link href={`/campaigns?open=${c.id}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">
                            {c.title}
                          </Link>
                          <CampaignBadge value={c.campaign!.status} />
                        </div>
                        <p className="mb-1.5 mt-0.5 text-[12px] text-faint">
                          {[c.client?.name, c.campaign!.endDate ? `ends ${fmtDate(c.campaign!.endDate, "UTC")}` : null, fmtMoney(Number(c.campaign!.budget), currency)].filter(Boolean).join(" · ")}
                        </p>
                        <div className="flex items-center gap-2.5">
                          <Bar value={finished} max={total} tone="mint" />
                          <span className="shrink-0 text-[12px] tabular-nums text-muted">
                            {finished}/{total}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
