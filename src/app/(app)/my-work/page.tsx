import { EmptyState, Metric, PageHeader } from "@/components/ui/core";
import { NewWorkButton } from "@/components/shell/client";
import { TaskTable } from "@/components/task/table";
import { dayKey } from "@/lib/format";
import { APPROVAL, PRIORITY, STATUS, TASK_TYPE } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { listTasks } from "@/lib/task-service";

export const metadata = { title: "My work" };

export default async function MyWorkPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "tasks", "view")) return <EmptyState title="No access">Your current role cannot view tasks.</EmptyState>;
  const { timezone } = await getSettings("locale");
  const tasks = await listTasks(ctx, { assigneeId: ctx.user.id, type: { not: "EPIC" } }, [{ statusCategory: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }]);
  const today = dayKey(new Date(), timezone);
  const open = tasks.filter((t) => t.statusCategory !== "DONE");

  return (
    <>
      <PageHeader
        title="My work"
        help="myWork"
        legends={[
          { title: "Task types", items: TASK_TYPE },
          { title: "Status groups", items: STATUS },
          { title: "Priorities", items: PRIORITY },
          { title: "Approval states", items: APPROVAL },
        ]}
        subtitle="Everything assigned to you, whether it is in a project or a quick assignment."
      >
        <NewWorkButton label="New task" />
      </PageHeader>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Metric tone="sky" label="Open" value={open.length} help="metricOpen" />
        <Metric tone="rose" label="Overdue" value={open.filter((t) => t.dueDate && t.dueDate.slice(0, 10) < today).length} help="metricOverdue" />
        <Metric tone="peach" label="Due today" value={open.filter((t) => t.dueDate?.slice(0, 10) === today).length} help="Unfinished tasks with today's deadline." />
        <Metric tone="butter" label="Changes requested" value={tasks.filter((t) => t.approvalStatus === "CHANGES_REQUESTED").length} help="Work a reviewer sent back to you. Rework it and submit again." />
      </div>
      <TaskTable tasks={tasks} columns={["task", "brand", "project", "due", "priority", "status", "approval"]} emptyTitle="Nothing is assigned to you" emptyText="When someone assigns you a task it appears here, and you get a notification." />
    </>
  );
}
