import { Backlog, CreateSprintButton, EpicStrip, type BacklogSprint } from "@/components/project/backlog";
import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/format";
import { PRIORITY, SPRINT_STATE, STATUS, TASK_TYPE } from "@/lib/help";
import { loadProject } from "@/lib/project-service";
import { getSettings } from "@/lib/settings";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "Backlog" };

export default async function BacklogPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { ctx, project, canView, canManageSprints } = await loadProject(key);
  if (!canView) return null;

  const [sprintRows, tasks, epics, locale] = await Promise.all([
    prisma.sprint.findMany({ where: { projectId: project.id, state: { not: "COMPLETED" } }, orderBy: { createdAt: "asc" } }),
    listTasks(ctx, {
      projectId: project.id,
      type: { notIn: ["EPIC", "SUBTASK"] },
      OR: [{ sprintId: null, statusCategory: { not: "DONE" } }, { sprint: { state: { not: "COMPLETED" } } }],
    }),
    listTasks(ctx, { projectId: project.id, type: "EPIC" }),
    getSettings("locale"),
  ]);

  // Active sprint first, then planned sprints in the order they were created.
  const sprints: BacklogSprint[] = [...sprintRows.filter((s) => s.state === "ACTIVE"), ...sprintRows.filter((s) => s.state === "PLANNED")].map((s) => ({
    id: s.id,
    name: s.name,
    state: s.state as "ACTIVE" | "PLANNED",
    goal: s.goal,
    startDate: s.startDate?.toISOString() ?? null,
    endDate: s.endDate?.toISOString() ?? null,
  }));

  return (
    <>
      <PageHeader
        title="Backlog"
        help="backlog"
        legends={[
          { title: "Sprint states", items: SPRINT_STATE },
          { title: "Task types", items: TASK_TYPE },
          { title: "Priorities", items: PRIORITY },
          { title: "Status groups", items: STATUS },
        ]}
        subtitle="Drag a task by its handle to reorder it or to move it into a sprint. On a phone, use the “Move to…” menu on each row."
      >
        {canManageSprints && <CreateSprintButton projectId={project.id} />}
      </PageHeader>

      <EpicStrip projectId={project.id} epics={epics} />

      {!tasks.length && !sprints.length && (
        <div className="mb-6">
          <EmptyState title="Nothing in the backlog yet">
            The backlog is the ordered list of work for this project. Add the first task with “Add task” below
            {canManageSprints ? ", then use “Create sprint” to plan a block of work and drag tasks into it." : ". Sprints are created by people whose role can manage sprints."}
          </EmptyState>
        </div>
      )}

      <Backlog projectId={project.id} sprints={sprints} tasks={tasks} canManage={canManageSprints} today={dayKey(new Date(), locale.timezone)} />
    </>
  );
}
