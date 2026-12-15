import { Download } from "lucide-react";
import { NewWorkButton } from "@/components/shell/client";
import { TaskTable } from "@/components/task/table";
import { PageHeader, buttonClass } from "@/components/ui/core";
import { APPROVAL, PRIORITY, STATUS, TASK_TYPE } from "@/lib/help";
import { loadProject } from "@/lib/project-service";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "Table" };

export default async function TablePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { ctx, project, canView } = await loadProject(key);
  if (!canView) return null;

  const tasks = await listTasks(ctx, { projectId: project.id }, [{ number: "asc" }]);

  return (
    <>
      <PageHeader
        title="Table"
        help="table"
        legends={[
          { title: "Task types", items: TASK_TYPE },
          { title: "Status groups", items: STATUS },
          { title: "Priorities", items: PRIORITY },
          { title: "Approval states", items: APPROVAL },
        ]}
        subtitle="Includes campaigns, epics and subtasks. Click a column heading to sort; click a row to open the task."
      >
        {tasks.length > 0 && (
          <a href={`/api/export/tasks?project=${encodeURIComponent(project.key)}`} className={buttonClass("soft")} title="Download these tasks as a spreadsheet file">
            <Download size={15} aria-hidden /> Export CSV
          </a>
        )}
        <NewWorkButton label="Add task" projectId={project.id} />
      </PageHeader>
      <TaskTable
        tasks={tasks}
        columns={["task", "brand", "assignee", "due", "priority", "status", "approval", "sprint", "points"]}
        emptyTitle="No tasks in this project yet"
        emptyText="A task is one piece of work with an assignee and a deadline. Create the first one with “Add task”, or plan work from the Backlog tab."
      />
    </>
  );
}
