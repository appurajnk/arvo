import { DangerCard, DetailsCard, MembersCard, WorkflowCard } from "@/components/project/settings";
import { PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { STATUS } from "@/lib/help";
import { listOrgUsers, loadProject } from "@/lib/project-service";

export const metadata = { title: "Project settings" };

export default async function ProjectSettingsPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { ctx, project, canView, canEdit, canDelete } = await loadProject(key);
  if (!canView) return null;

  const [members, statuses, users, clients] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId: project.id }, select: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } }),
    prisma.workflowStatus.findMany({ where: { projectId: project.id }, orderBy: [{ order: "asc" }, { id: "asc" }], include: { _count: { select: { tasks: true } } } }),
    listOrgUsers(ctx.orgId),
    prisma.client.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const info = { id: project.id, key: project.key, name: project.name, description: project.description, clientId: project.clientId, leadId: project.leadId, archived: project.archived };
  // The lead always has access, so show them in the member list even if no member row exists.
  const memberList = members.map((m) => m.user);
  if (project.lead && !memberList.some((m) => m.id === project.lead!.id)) memberList.unshift(project.lead);

  // Keep a lead who has since been deactivated selectable, so saving the details does not drop them.
  const leadOptions = project.lead && !users.some((u) => u.id === project.lead!.id) ? [...users, project.lead] : users;

  return (
    <>
      <PageHeader
        title="Settings"
        help="projectSettings"
        legends={[{ title: "Column groups", items: STATUS }]}
        subtitle={canEdit ? undefined : "Your role can view these settings but not change them. Ask the project lead or an agency admin if something needs to change."}
      />
      <div className="max-w-4xl space-y-4">
        <DetailsCard project={info} users={leadOptions} clients={clients} canEdit={canEdit} />
        <MembersCard projectId={project.id} leadId={project.leadId} members={memberList} users={users} canEdit={canEdit} />
        <WorkflowCard
          projectId={project.id}
          statuses={statuses.map((s) => ({ id: s.id, name: s.name, category: s.category, taskCount: s._count.tasks }))}
          canEdit={canEdit}
        />
        <DangerCard project={info} canEdit={canEdit} canDelete={canDelete} />
      </div>
    </>
  );
}
