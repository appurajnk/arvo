import Link from "next/link";
import { BoardView } from "@/components/project/board-view";
import { NewWorkButton } from "@/components/shell/client";
import { SprintBadge } from "@/components/ui/badges";
import { EmptyState, PageHeader, SectionTitle, buttonClass } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PRIORITY, STATUS, TASK_TYPE } from "@/lib/help";
import { loadProject } from "@/lib/project-service";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "Board" };

export default async function BoardPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { ctx, project, canView } = await loadProject(key);
  if (!canView) return null;

  const [statuses, sprint] = await Promise.all([
    prisma.workflowStatus.findMany({ where: { projectId: project.id }, orderBy: [{ order: "asc" }, { id: "asc" }] }),
    prisma.sprint.findFirst({ where: { projectId: project.id, state: "ACTIVE" } }),
  ]);
  const tasks = await listTasks(ctx, { projectId: project.id, type: { not: "EPIC" }, ...(sprint ? { sprintId: sprint.id } : {}) });
  const columns = statuses.map((s) => ({ id: s.id, title: s.name, category: s.category }));
  const backlogHref = `/projects/${project.key}/backlog`;

  return (
    <>
      <PageHeader
        title="Board"
        help="board"
        legends={[
          { title: "Column groups", items: STATUS },
          { title: "Task types", items: TASK_TYPE },
          { title: "Priorities", items: PRIORITY },
        ]}
        subtitle={
          sprint
            ? `${sprint.name}${sprint.startDate && sprint.endDate ? ` · ${fmtDate(sprint.startDate, "UTC")} - ${fmtDate(sprint.endDate, "UTC")}` : ""}${sprint.goal ? ` · Goal: ${sprint.goal}` : ""}`
            : undefined
        }
      >
        {sprint && <SprintBadge value={sprint.state} />}
        <NewWorkButton label="Add task" projectId={project.id} sprintId={sprint?.id} variant="soft" />
      </PageHeader>

      {!sprint && (
        <div className="mb-6">
          <EmptyState
            title="No sprint is active"
            action={
              <Link href={backlogHref} className={buttonClass("primary")}>
                Go to the backlog
              </Link>
            }
          >
            The board normally shows the sprint the team is working on. Open the backlog, add tasks to a sprint and choose “Start sprint”. Until then, every task in the project is shown below.
          </EmptyState>
        </div>
      )}

      {!sprint && (
        <SectionTitle help="Every task in this project that is not a campaign or epic, whether or not it is in a sprint. Drag a card to another column to change its status.">All project tasks</SectionTitle>
      )}

      {columns.length ? (
        <BoardView
          columns={columns}
          tasks={tasks}
          emptyHint={tasks.length ? undefined : sprint ? "No tasks here. Plan tasks into this sprint from the backlog." : "No tasks yet. Use “Add task”."}
        />
      ) : (
        <EmptyState
          title="This project has no board columns"
          action={
            <Link href={`/projects/${project.key}/settings`} className={buttonClass("soft")}>
              Open project settings
            </Link>
          }
        >
          Columns are the steps a task moves through, such as To do, In progress and Done. Add them under Settings, in “Workflow columns”.
        </EmptyState>
      )}
    </>
  );
}
