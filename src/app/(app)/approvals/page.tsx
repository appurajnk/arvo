import { EmptyState, Metric, PageHeader, SectionTitle } from "@/components/ui/core";
import { APPROVAL } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { listTasks } from "@/lib/task-service";
import { ApprovalQueue } from "./queue";

export const metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "approvals", "view")) return <EmptyState title="No access">Your current role cannot view approvals.</EmptyState>;
  const canApprove = can(ctx.perms, "approvals", "approve");
  const tasks = await listTasks(ctx, { type: { not: "EPIC" }, approvalStatus: { in: ["PENDING_REVIEW", "CHANGES_REQUESTED"] } }, [{ updatedAt: "asc" }]);
  const pending = tasks.filter((t) => t.approvalStatus === "PENDING_REVIEW");
  const changes = tasks.filter((t) => t.approvalStatus === "CHANGES_REQUESTED");

  return (
    <>
      <PageHeader
        title="Approvals"
        help="approvals"
        legends={[{ title: "Approval states", items: APPROVAL }]}
        subtitle={
          canApprove
            ? "Work submitted for sign-off. Open a task to see the files and discussion, then approve it or request changes."
            : "Work you can see that is waiting for sign-off or was sent back. To submit your own work, open the task and choose “Submit for review”."
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:max-w-xl">
        <Metric tone="butter" label="Waiting for review" value={pending.length} help="Submitted work that nobody has approved or sent back yet." />
        <Metric tone="peach" label="Changes requested" value={changes.length} help="Work a reviewer sent back. The assignee needs to rework it and submit again." />
      </div>

      <section className="mb-8">
        <SectionTitle help="Oldest first, so nothing waits too long.">Waiting for review</SectionTitle>
        {pending.length ? (
          <ApprovalQueue tasks={pending} canApprove={canApprove} />
        ) : (
          <EmptyState title="Nothing is waiting for review">When someone submits a task for approval it appears here.</EmptyState>
        )}
      </section>

      {changes.length > 0 && (
        <section>
          <SectionTitle help="These went back to the assignee. They return to the list above once resubmitted.">Changes requested</SectionTitle>
          <ApprovalQueue tasks={changes} canApprove={false} />
        </section>
      )}
    </>
  );
}
