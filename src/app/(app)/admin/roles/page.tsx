import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { SCOPE } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { RolesClient } from "./client";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "roles", "manage")) {
    return (
      <>
        <PageHeader title="Roles & permissions" help="roles" legends={[{ title: "Scope", items: SCOPE }]} />
        <EmptyState title="Your role cannot manage roles">
          The {ctx.roleName} role does not include the &quot;Roles &amp; permissions: Manage&quot; permission. Ask an agency admin to add it, or switch to another role from the top bar.
        </EmptyState>
      </>
    );
  }

  const [roles, holders] = await Promise.all([
    prisma.role.findMany({ where: { organizationId: ctx.orgId }, include: { permissions: true }, orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }] }),
    prisma.membership.groupBy({ by: ["roleId"], where: { organizationId: ctx.orgId }, _count: { _all: true } }),
  ]);
  const count = new Map(holders.map((h) => [h.roleId, h._count._all]));

  return (
    <RolesClient
      activeRoleName={ctx.roleName}
      roles={roles.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        isSystem: r.isSystem,
        members: count.get(r.id) ?? 0,
        permissions: r.permissions.map((p) => ({ module: p.module, action: p.action, scope: p.scope })),
      }))}
    />
  );
}
