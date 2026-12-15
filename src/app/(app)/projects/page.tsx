import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { NewProjectButton } from "@/components/project/new-project";
import { Avatar, Badge, Bar, EmptyState, PageHeader } from "@/components/ui/core";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/db";
import { SPRINT_STATE, type Legend } from "@/lib/help";
import { can, projectViewWhere } from "@/lib/permissions";
import { listOrgUsers } from "@/lib/project-service";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Projects" };

const CARD_LEGEND: Legend = {
  client: { label: "Client", tone: "sky", help: "A project for a client brand." },
  internal: { label: "Internal", tone: "lilac", help: "The agency's own work, with no client." },
  archived: { label: "Archived", tone: "sand", help: "Closed. Kept for reference; hidden from task forms." },
};

export default async function ProjectsPage() {
  const ctx = await requireMember();
  const scope = projectViewWhere(ctx.actor);
  if (!scope) {
    return (
      <>
        <PageHeader title="Projects" help="projects" />
        <EmptyState title="No access to projects">Your current role cannot view projects. Ask an agency admin to give the role the &quot;Projects - View&quot; permission.</EmptyState>
      </>
    );
  }

  const canCreate = can(ctx.perms, "projects", "create");
  const [projects, users, clients] = await Promise.all([
    prisma.project.findMany({
      where: { AND: [{ organizationId: ctx.orgId }, scope as Prisma.ProjectWhereInput] },
      include: {
        client: { select: { name: true } },
        lead: { select: { name: true } },
        sprints: { where: { state: "ACTIVE" }, select: { name: true }, take: 1 },
      },
      orderBy: [{ archived: "asc" }, { name: "asc" }],
    }),
    canCreate ? listOrgUsers(ctx.orgId) : Promise.resolve([]),
    canCreate ? prisma.client.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);

  const counts = projects.length
    ? await prisma.task.groupBy({
        by: ["projectId", "statusCategory"],
        where: { organizationId: ctx.orgId, projectId: { in: projects.map((p) => p.id) }, type: { not: "EPIC" } },
        _count: { _all: true },
      })
    : [];
  const stat = new Map<string, { total: number; done: number }>();
  for (const c of counts) {
    if (!c.projectId) continue;
    const s = stat.get(c.projectId) ?? { total: 0, done: 0 };
    s.total += c._count._all;
    if (c.statusCategory === "DONE") s.done += c._count._all;
    stat.set(c.projectId, s);
  }

  const newButton = canCreate ? <NewProjectButton users={users} clients={clients} currentUserId={ctx.user.id} /> : null;

  return (
    <>
      <PageHeader
        title="Projects"
        help="projects"
        legends={[
          { title: "Card colours", items: CARD_LEGEND },
          { title: "Sprint states", items: SPRINT_STATE },
        ]}
        subtitle="Open a project to plan its backlog, run sprints and follow the board."
      >
        {newButton}
      </PageHeader>

      {!projects.length ? (
        <EmptyState title="No projects yet" action={newButton}>
          A project holds a backlog, sprints and a board for one stream of work - a client brand&apos;s campaigns or internal agency work.{" "}
          {canCreate ? "Create the first one with \"New project\"." : "Projects appear here once you lead one or are added as a member."}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const s = stat.get(p.id) ?? { total: 0, done: 0 };
            const open = s.total - s.done;
            const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
            const tone = p.archived ? "sand" : p.client ? "sky" : "lilac";
            return (
              <li key={p.id}>
                <Link href={`/projects/${p.key}/backlog`} className={cn("lift press flex h-full flex-col rounded-3xl p-5", `tone-${tone}`)}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-bold tracking-wider opacity-70">{p.key}</p>
                      <h2 className="mt-0.5 line-clamp-2 break-words text-[17px] font-semibold leading-snug text-ink">{p.name}</h2>
                    </div>
                    {p.archived && <span className="shrink-0 rounded-full bg-black/10 px-2.5 py-0.5 text-[11.5px] font-semibold">Archived</span>}
                  </div>
                  <p className="mt-1 truncate text-[13px] opacity-80">{p.client?.name ?? "Internal"}</p>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-[12.5px]">
                    <div className="min-w-0">
                      <dt className="opacity-70">Lead</dt>
                      <dd className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
                        <Avatar name={p.lead?.name} size={20} />
                        <span className="truncate">{p.lead?.name ?? "No lead"}</span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="opacity-70">Active sprint</dt>
                      <dd className="mt-1 truncate font-semibold text-ink">{p.sprints[0]?.name ?? "None"}</dd>
                    </div>
                  </dl>

                  <div className="mt-auto pt-4">
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span>
                        <span className="font-semibold tabular-nums text-ink">{open}</span> open task{open === 1 ? "" : "s"}
                      </span>
                      <span className="tabular-nums opacity-80">
                        {s.done} of {s.total} done ({pct}%)
                      </span>
                    </div>
                    <Bar value={s.done} max={s.total} tone="mint" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {projects.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-[12px] text-faint">
          <Badge tone="sky">Client</Badge>
          <Badge tone="lilac">Internal</Badge>
          <Badge tone="sand">Archived</Badge>
          <span>Card colour shows the kind of project. Progress counts tasks, not campaigns or epics.</span>
        </p>
      )}
    </>
  );
}
