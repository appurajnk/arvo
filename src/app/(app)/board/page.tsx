import { EmptyState, PageHeader } from "@/components/ui/core";
import { NewWorkButton } from "@/components/shell/client";
import { APPROVAL, PRIORITY, STATUS, TASK_TYPE } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { listTasks } from "@/lib/task-service";
import { AllWorkBoard } from "./all-work-board";

export const metadata = { title: "All work board" };

export default async function BoardPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "tasks", "view")) return <EmptyState title="No access">Your current role cannot view tasks.</EmptyState>;
  const tasks = await listTasks(ctx, { type: { notIn: ["EPIC", "SUBTASK"] } });

  return (
    <>
      <PageHeader
        title="All work board"
        help="allWorkBoard"
        legends={[
          { title: "Columns", items: STATUS },
          { title: "Card colours (task types)", items: TASK_TYPE },
          { title: "Priorities", items: PRIORITY },
          { title: "Approval states", items: APPROVAL },
        ]}
        subtitle="Every task on one board, including quick assignments that are not in a project. Each project also has its own board with its own columns."
      >
        <NewWorkButton label="New task" />
      </PageHeader>
      {tasks.length ? (
        <AllWorkBoard tasks={tasks} />
      ) : (
        <EmptyState title="No tasks yet">Tasks appear here as cards as soon as they are created. Drag a card between columns to update its status.</EmptyState>
      )}
    </>
  );
}
