"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/notify";
import { can, MODULES, SCOPES } from "@/lib/permissions";
import { Forbidden, requireMember, type MemberContext } from "@/lib/session";
import { audit, getSettings } from "@/lib/settings";

/** Signed-in agency member who holds the given permission, or Forbidden. */
async function allowed(module: string, action: string): Promise<MemberContext> {
  const ctx = await requireMember();
  if (!can(ctx.perms, module, action)) throw new Forbidden();
  return ctx;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const Name = z.string().trim().min(1, "A name is required.").max(120, "That name is too long.");
const Department = z.string().trim().max(120, "That department name is too long.");
const Designation = z.string().trim().max(120, "That designation is too long.");
const RoleIds = z.array(z.string().min(1)).max(50);

/** Keeps only role ids that belong to this agency. */
async function orgRoles(orgId: string, ids: string[]) {
  const roles = await prisma.role.findMany({ where: { organizationId: orgId, id: { in: [...new Set(ids)] } } });
  if (roles.length !== new Set(ids).size) throw new Forbidden("One of the chosen roles does not exist in this agency. Refresh the page and try again.");
  return roles;
}

/**
 * Only someone acting as the built-in Admin role may hand that role out.
 * Otherwise anyone allowed to manage employees could make themselves an Admin.
 */
async function guardSystemRoles(ctx: MemberContext, adding: { name: string; isSystem: boolean }[]) {
  const sys = adding.find((r) => r.isSystem);
  if (!sys) return;
  const mine = await prisma.membership.findUnique({ where: { id: ctx.personaId }, include: { role: true } });
  if (!mine?.role.isSystem) throw new Forbidden(`Only someone signed in with the ${sys.name} role can give the ${sys.name} role to a person.`);
}

// ---------- Employees ----------

const InviteInput = z.object({
  name: Name,
  email: z.string().trim().toLowerCase().max(200).regex(EMAIL_RE, "Enter a valid email address."),
  department: Department,
  designation: Designation,
  roleIds: RoleIds.min(1, "Choose at least one role."),
});

export async function inviteEmployee(input: z.input<typeof InviteInput>) {
  return run(async () => {
    const ctx = await allowed("employees", "manage");
    const v = InviteInput.parse(input);
    const roles = await orgRoles(ctx.orgId, v.roleIds);

    await guardSystemRoles(ctx, roles);

    let user = await prisma.user.findUnique({ where: { email: v.email } });
    if (user) {
      const memberships = await prisma.membership.findMany({ where: { userId: user.id }, select: { organizationId: true } });
      if (memberships.some((m) => m.organizationId === ctx.orgId)) throw new Forbidden(`${v.email} is already in this agency. Use Edit on their row to change their roles.`);
      if (!user.active) {
        // Deactivated and still belonging to another agency: not ours to switch back on.
        if (memberships.length > 0) throw new Forbidden(`${v.email} has been deactivated in another agency and cannot sign in. That agency must reactivate the account first.`);
        // Deactivated and in no agency at all: inviting them again brings the account back.
        user = await prisma.user.update({ where: { id: user.id }, data: { active: true, name: v.name, department: v.department || null, designation: v.designation || null } });
      }
      // Otherwise an existing account (for example from another agency) keeps its own name and department.
    } else {
      user = await prisma.user.create({ data: { email: v.email, name: v.name, department: v.department || null, designation: v.designation || null } });
    }
    const userId = user.id;
    await prisma.membership.createMany({ data: roles.map((r) => ({ userId, organizationId: ctx.orgId, roleId: r.id })), skipDuplicates: true });

    const branding = await getSettings("branding");
    const app = branding.appName || "Arvo";
    await notify([user.id], {
      title: `You have been added to ${ctx.orgName} on ${app}`,
      body: `${ctx.user.name} invited you as ${roles.map((r) => r.name).join(", ")}. Sign in with Google using ${v.email} - no password is needed.`,
      link: "/",
      orgId: ctx.orgId,
    });
    await audit("employee.invited", `${v.email} as ${roles.map((r) => r.name).join(", ")}`, ctx.user.email, ctx.orgId);
    return { id: user.id };
  });
}

const EmployeeInput = z.object({
  userId: z.string().min(1),
  name: Name,
  department: Department,
  designation: Designation,
  roleIds: RoleIds,
  active: z.boolean(),
});

export async function updateEmployee(input: z.input<typeof EmployeeInput>) {
  return run(async () => {
    const ctx = await allowed("employees", "manage");
    const v = EmployeeInput.parse(input);

    const current = await prisma.membership.findMany({ where: { userId: v.userId, organizationId: ctx.orgId }, include: { user: true, role: true } });
    const user = current[0]?.user;
    if (!user) throw new Forbidden("That person is not in this agency.");
    const roles = await orgRoles(ctx.orgId, v.roleIds);
    const keep = new Set(roles.map((r) => r.id));
    const self = user.id === ctx.user.id;
    const held = new Set(current.map((m) => m.roleId));
    await guardSystemRoles(ctx, roles.filter((r) => !held.has(r.id)));

    if (self && !v.active) throw new Forbidden("You cannot deactivate your own account.");
    if (self && keep.size === 0) throw new Forbidden("You cannot remove your own last role - you would lose access to this agency.");
    if (!v.active && user.active && user.isPlatformAdmin) throw new Forbidden("A platform admin cannot be deactivated from an agency.");

    // The system Admin role must always have at least one active holder, or nobody could manage the agency.
    for (const m of current) {
      if (!m.role.isSystem) continue;
      const losing = !keep.has(m.roleId) || (!v.active && user.active);
      if (!losing) continue;
      const others = await prisma.membership.count({ where: { roleId: m.roleId, userId: { not: user.id }, user: { active: true } } });
      if (others === 0) {
        throw new Forbidden(`${user.name} is the only active person with the ${m.role.name} role. Give that role to someone else first.`);
      }
    }

    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { name: v.name, department: v.department || null, designation: v.designation || null, active: v.active } }),
      prisma.membership.deleteMany({ where: { userId: user.id, organizationId: ctx.orgId, roleId: { notIn: [...keep] } } }),
      prisma.membership.createMany({ data: [...keep].map((roleId) => ({ userId: user.id, organizationId: ctx.orgId, roleId })), skipDuplicates: true }),
    ]);

    const changes: string[] = [];
    if (user.active !== v.active) changes.push(v.active ? "reactivated" : "deactivated");
    const before = current.map((m) => m.role.name).sort().join(", ");
    const after = roles.map((r) => r.name).sort().join(", ");
    if (before !== after) changes.push(`roles: ${before || "none"} -> ${after || "none (removed from agency)"}`);
    if (user.name !== v.name) changes.push(`renamed to ${v.name}`);
    if ((user.department ?? "") !== v.department) changes.push(`department: ${v.department || "none"}`);
    if ((user.designation ?? "") !== v.designation) changes.push(`designation: ${v.designation || "none"}`);
    if (changes.length) await audit("employee.updated", `${user.email}: ${changes.join("; ")}`, ctx.user.email, ctx.orgId);
  });
}

// ---------- Roles ----------

const RoleInput = z.object({
  name: z.string().trim().min(1, "The role needs a name.").max(60, "That role name is too long."),
  description: z.string().trim().max(300, "That description is too long."),
});

export async function createRole(input: z.input<typeof RoleInput>) {
  return run(async () => {
    const ctx = await allowed("roles", "manage");
    const v = RoleInput.parse(input);
    const clash = await prisma.role.findFirst({ where: { organizationId: ctx.orgId, name: { equals: v.name, mode: "insensitive" } } });
    if (clash) throw new Forbidden(`A role called "${clash.name}" already exists.`);
    const role = await prisma.role.create({ data: { organizationId: ctx.orgId, name: v.name, description: v.description } });
    await audit("role.created", v.name, ctx.user.email, ctx.orgId);
    return { id: role.id };
  });
}

export async function deleteRole(roleId: string) {
  return run(async () => {
    const ctx = await allowed("roles", "manage");
    const role = await prisma.role.findFirst({ where: { id: String(roleId), organizationId: ctx.orgId }, include: { _count: { select: { memberships: true } } } });
    if (!role) throw new Forbidden("That role no longer exists.");
    if (role.isSystem) throw new Forbidden(`The ${role.name} role is built in and cannot be deleted.`);
    if (role._count.memberships > 0) throw new Forbidden("People still hold this role. Remove it from them on the Employees screen first.");
    await prisma.role.delete({ where: { id: role.id } });
    await audit("role.deleted", role.name, ctx.user.email, ctx.orgId);
  });
}

const GrantsInput = z.array(z.object({ module: z.string(), action: z.string(), scope: z.string() })).max(200);

/** Replaces every permission of a role with the ticked ones. */
export async function saveRolePermissions(roleId: string, grants: z.input<typeof GrantsInput>) {
  return run(async () => {
    const ctx = await allowed("roles", "manage");
    const role = await prisma.role.findFirst({ where: { id: String(roleId), organizationId: ctx.orgId } });
    if (!role) throw new Forbidden("That role no longer exists.");
    if (role.isSystem) throw new Forbidden(`The ${role.name} role always has full access and cannot be edited.`);

    // Keep only grants that exist in the catalogue; unscoped modules always store "all".
    const clean = new Map<string, { roleId: string; module: string; action: string; scope: string }>();
    for (const g of GrantsInput.parse(grants)) {
      const mod = MODULES.find((m) => m.key === g.module);
      if (!mod || !mod.actions.includes(g.action)) continue;
      const scope = mod.scoped && (SCOPES as string[]).includes(g.scope) ? g.scope : "all";
      clean.set(`${mod.key}:${g.action}`, { roleId: role.id, module: mod.key, action: g.action, scope });
    }

    await prisma.$transaction([prisma.rolePermission.deleteMany({ where: { roleId: role.id } }), prisma.rolePermission.createMany({ data: [...clean.values()] })]);
    await audit("role.permissions.saved", `${role.name}: ${clean.size} permission(s)`, ctx.user.email, ctx.orgId);
  });
}

// ---------- Channels ----------

const ChannelInput = z.object({
  name: z.string().trim().min(1, "The channel needs a name.").max(60, "That channel name is too long."),
  kind: z.enum(["DIGITAL", "OFFLINE"], "Choose Digital or Offline."),
});

export async function addChannel(input: z.input<typeof ChannelInput>) {
  return run(async () => {
    const ctx = await allowed("settings", "manage");
    const v = ChannelInput.parse(input);
    const last = await prisma.channel.findFirst({ where: { organizationId: ctx.orgId }, orderBy: { order: "desc" } });
    await prisma.channel.create({ data: { organizationId: ctx.orgId, name: v.name, kind: v.kind, order: (last?.order ?? -1) + 1 } });
    await audit("channel.created", `${v.name} (${v.kind.toLowerCase()})`, ctx.user.email, ctx.orgId);
  });
}

export async function updateChannel(channelId: string, input: z.input<typeof ChannelInput>) {
  return run(async () => {
    const ctx = await allowed("settings", "manage");
    const v = ChannelInput.parse(input);
    const channel = await prisma.channel.findFirst({ where: { id: String(channelId), organizationId: ctx.orgId } });
    if (!channel) throw new Forbidden("That channel no longer exists.");
    await prisma.channel.update({ where: { id: channel.id }, data: { name: v.name, kind: v.kind } });
    await audit("channel.updated", `${channel.name} -> ${v.name} (${v.kind.toLowerCase()})`, ctx.user.email, ctx.orgId);
  });
}

export async function moveChannel(channelId: string, direction: "up" | "down") {
  return run(async () => {
    const ctx = await allowed("settings", "manage");
    const list = await prisma.channel.findMany({ where: { organizationId: ctx.orgId }, orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true } });
    const from = list.findIndex((c) => c.id === channelId);
    if (from < 0) throw new Forbidden("That channel no longer exists.");
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= list.length) return;
    const moved = list.splice(from, 1)[0]!;
    list.splice(to, 0, moved);
    await prisma.$transaction(list.map((c, order) => prisma.channel.update({ where: { id: c.id }, data: { order } })));
  });
}

export async function deleteChannel(channelId: string) {
  return run(async () => {
    const ctx = await allowed("settings", "manage");
    const channel = await prisma.channel.findFirst({ where: { id: String(channelId), organizationId: ctx.orgId }, include: { _count: { select: { tasks: true } } } });
    if (!channel) throw new Forbidden("That channel no longer exists.");
    await prisma.channel.delete({ where: { id: channel.id } });
    await audit("channel.deleted", `${channel.name}; ${channel._count.tasks} task(s) now have no channel`, ctx.user.email, ctx.orgId);
  });
}
