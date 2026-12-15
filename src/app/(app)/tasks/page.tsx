import { Download } from "lucide-react";
import { EmptyState, PageHeader, buttonClass } from "@/components/ui/core";
import { NewWorkButton } from "@/components/shell/client";
import { TaskTable } from "@/components/task/table";
import { APPROVAL, PRIORITY, STATUS, TASK_TYPE } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "All tasks" };

export default async function TasksPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "tasks", "view")) return <EmptyState title="No access">Your current role cannot view tasks.</EmptyState>;
  const tasks = await listTasks(ctx, { type: { not: "EPIC" } }, [{ createdAt: "desc" }]);

  return (
    <>
      <PageHeader
        title="All tasks"
        help="tasks"
        legends={[
          { title: "Task types", items: TASK_TYPE },
          { title: "Status groups", items: STATUS },
          { title: "Priorities", items: PRIORITY },
          { title: "Approval states", items: APPROVAL },
        ]}
        subtitle="Every task you are allowed to see, across all projects and quick assignments. Click a row to open it."
      >
        {can(ctx.perms, "reports", "view") && (
          <a href="/api/export/tasks" className={buttonClass("soft")} title="Download these tasks as a spreadsheet file">
            <Download size={15} aria-hidden /> Export CSV
          </a>
        )}
        <NewWorkButton label="New task" />
      </PageHeader>
      <TaskTable tasks={tasks} emptyTitle="No tasks yet" emptyText="A task is a piece of work assigned to someone with a deadline. Create the first one with “New task”." />
    </>
  );
}
