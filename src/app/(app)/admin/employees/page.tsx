import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import type { Legend } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { EmployeesClient, type Person } from "./client";

export const metadata = { title: "Employees" };

const PERSON_STATUS: Legend = {
  active: { label: "Active", tone: "mint", help: "Can sign in and has signed in at least once." },
  invited: { label: "Not signed in yet", tone: "butter", help: "Invited, but has never signed in. They can sign in with Google at any time." },
  off: { label: "Deactivated", tone: "rose", help: "Cannot sign in. Their past work is kept." },
};

const ROLE_KIND: Legend = {
  system: { label: "Admin", tone: "lilac", help: "The built-in role with full access to this agency. At least one active person always holds it." },
  custom: { label: "Other roles", tone: "sky", help: "Roles whose permissions are set on the Roles & permissions screen." },
};

export default async function EmployeesPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "employees", "view")) {
    return (
      <>
        <PageHeader title="Employees" help="employees" />
        <EmptyState title="Your role cannot see the team directory">
          The {ctx.roleName} role does not include the &quot;Employees: View&quot; permission. Ask an agency admin to add it, or switch to another role from the top bar.
        </EmptyState>
      </>
    );
  }

  const [memberships, roles, locale, mine] = await Promise.all([
    prisma.membership.findMany({ where: { organizationId: ctx.orgId }, include: { user: true, role: true }, orderBy: { createdAt: "asc" } }),
    prisma.role.findMany({ where: { organizationId: ctx.orgId }, orderBy: [{ isSystem: "desc" }, { name: "asc" }] }),
    getSettings("locale"),
    prisma.membership.findUnique({ where: { id: ctx.personaId }, include: { role: true } }),
  ]);

  const byUser = new Map<string, Person>();
  for (const m of memberships) {
    const u = m.user;
    let p = byUser.get(u.id);
    if (!p) {
      p = {
        id: u.id,
        name: u.name,
        email: u.email,
        department: u.department ?? "",
        designation: u.designation ?? "",
        active: u.active,
        isPlatformAdmin: u.isPlatformAdmin,
        status: !u.active ? "off" : u.lastLoginAt ? "active" : "invited",
        lastLogin: u.lastLoginAt ? fmtDateTime(u.lastLoginAt, locale.timezone) : "",
        roles: [],
      };
      byUser.set(u.id, p);
    }
    p.roles.push({ id: m.role.id, name: m.role.name, isSystem: m.role.isSystem });
  }
  const people = [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const p of people) p.roles.sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.name.localeCompare(b.name));

  return (
    <>
      <EmployeesClient
        people={people}
        roles={roles.map((r) => ({ id: r.id, name: r.name, description: r.description, isSystem: r.isSystem }))}
        canManage={can(ctx.perms, "employees", "manage")}
        canGrantSystem={Boolean(mine?.role.isSystem)}
        selfId={ctx.user.id}
        timezone={locale.timezone}
        statusLegend={PERSON_STATUS}
        roleLegend={ROLE_KIND}
      />
    </>
  );
}
