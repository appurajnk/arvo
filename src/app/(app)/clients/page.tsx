import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { ClientList, type ClientRow } from "./client-list";

export const metadata = { title: "Client brands" };

export default async function ClientsPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "clients", "view")) return <EmptyState title="No access">Your current role cannot view client brands.</EmptyState>;

  const rows = await prisma.client.findMany({
    where: { organizationId: ctx.orgId },
    include: {
      projects: { select: { key: true, name: true }, where: { archived: false } },
      tasks: { select: { type: true, statusCategory: true, campaign: { select: { status: true } } } },
    },
    orderBy: { name: "asc" },
  });

  const clients: ClientRow[] = rows.map((c) => {
    const work = c.tasks.filter((t) => t.type !== "EPIC");
    return {
      id: c.id,
      name: c.name,
      contactName: c.contactName,
      email: c.email,
      phone: c.phone,
      notes: c.notes,
      projects: c.projects,
      activeCampaigns: c.tasks.filter((t) => t.campaign?.status === "ACTIVE").length,
      openTasks: work.filter((t) => t.statusCategory !== "DONE").length,
      totalTasks: work.length,
    };
  });

  return (
    <>
      <PageHeader title="Client brands" help="clients" subtitle="The brands you work for, their main contact, and how much work is open for each." />
      <ClientList
        clients={clients}
        canCreate={can(ctx.perms, "clients", "create")}
        canEdit={can(ctx.perms, "clients", "edit")}
        canDelete={can(ctx.perms, "clients", "delete")}
      />
    </>
  );
}
