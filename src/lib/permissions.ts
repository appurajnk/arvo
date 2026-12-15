/**
 * Permission engine. Pure functions only - no database access - so it can be unit tested.
 *
 * A role is a set of (module, action, scope) grants. Scope says which records the grant reaches:
 *   own    - records assigned to or created by the user (for projects: ones they lead)
 *   member - "own" plus everything inside projects the user is a member of
 *   all    - every record in the agency
 * Modules without per-record ownership ignore scope: any grant means access.
 */

export type Scope = "own" | "member" | "all";
export const SCOPES: Scope[] = ["own", "member", "all"];
const SCOPE_RANK: Record<Scope, number> = { own: 1, member: 2, all: 3 };

export type ModuleDef = { key: string; label: string; help: string; actions: string[]; scoped: boolean };

export const MODULES: ModuleDef[] = [
  { key: "tasks", label: "Tasks", help: "Work items: quick assignments and project tasks, bugs, stories and subtasks.", actions: ["view", "create", "edit", "delete"], scoped: true },
  { key: "projects", label: "Projects", help: "Containers of work with a backlog, sprints and boards.", actions: ["view", "create", "edit", "delete"], scoped: true },
  { key: "sprints", label: "Sprints", help: "Create, start and complete sprints, and plan the backlog.", actions: ["manage"], scoped: false },
  { key: "campaigns", label: "Campaigns", help: "Client promotions. A campaign groups tasks inside a brand's project.", actions: ["view", "create", "edit", "delete"], scoped: false },
  { key: "clients", label: "Client brands", help: "The brands the agency works for, and their contacts.", actions: ["view", "create", "edit", "delete"], scoped: false },
  { key: "approvals", label: "Approvals", help: "Review submitted work and approve it or request changes.", actions: ["view", "approve"], scoped: false },
  { key: "reports", label: "Reports", help: "Workload, delivery and sprint reports, and CSV export.", actions: ["view"], scoped: false },
  { key: "employees", label: "Employees", help: "The team directory. Manage = invite people, assign roles, deactivate.", actions: ["view", "manage"], scoped: false },
  { key: "roles", label: "Roles & permissions", help: "Create roles and edit this permission matrix.", actions: ["manage"], scoped: false },
  { key: "settings", label: "Agency settings", help: "Agency lists such as channels.", actions: ["manage"], scoped: false },
];

export const ACTION_LABELS: Record<string, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  approve: "Approve",
  manage: "Manage",
};

/** Map of "module:action" to the granted scope. */
export type Perms = Record<string, Scope>;

export function toPerms(rows: { module: string; action: string; scope: string }[]): Perms {
  const p: Perms = {};
  for (const r of rows) p[`${r.module}:${r.action}`] = (SCOPES.includes(r.scope as Scope) ? r.scope : "all") as Scope;
  return p;
}

export function scopeOf(perms: Perms, module: string, action: string): Scope | null {
  return perms[`${module}:${action}`] ?? null;
}

export function can(perms: Perms, module: string, action: string): boolean {
  return scopeOf(perms, module, action) !== null;
}

export type TaskRef = { assigneeId: string | null; reporterId: string | null; projectId: string | null };
export type Actor = { userId: string; perms: Perms; memberProjectIds: string[] };

function reaches(scope: Scope | null, actor: Actor, t: TaskRef): boolean {
  if (!scope) return false;
  if (scope === "all") return true;
  const own = t.assigneeId === actor.userId || t.reporterId === actor.userId;
  if (scope === "own") return own;
  return own || (t.projectId !== null && actor.memberProjectIds.includes(t.projectId));
}

export function canOnTask(actor: Actor, action: "view" | "edit" | "delete", t: TaskRef): boolean {
  return reaches(scopeOf(actor.perms, "tasks", action), actor, t);
}

/** Prisma `where` fragment limiting tasks to what the actor may view. null = no access. */
export function taskViewWhere(actor: Actor): Record<string, unknown> | null {
  const scope = scopeOf(actor.perms, "tasks", "view");
  if (!scope) return null;
  if (scope === "all") return {};
  const own = [{ assigneeId: actor.userId }, { reporterId: actor.userId }];
  if (scope === "own") return { OR: own };
  return { OR: [...own, { projectId: { in: actor.memberProjectIds } }] };
}

export type ProjectRef = { id: string; leadId: string | null };

export function canOnProject(actor: Actor, action: "view" | "edit" | "delete", p: ProjectRef): boolean {
  const scope = scopeOf(actor.perms, "projects", action);
  if (!scope) return false;
  if (scope === "all") return true;
  if (p.leadId === actor.userId) return true;
  return scope === "member" && actor.memberProjectIds.includes(p.id);
}

export function projectViewWhere(actor: Actor): Record<string, unknown> | null {
  const scope = scopeOf(actor.perms, "projects", "view");
  if (!scope) return null;
  if (scope === "all") return {};
  if (scope === "own") return { leadId: actor.userId };
  return { OR: [{ leadId: actor.userId }, { id: { in: actor.memberProjectIds } }] };
}

/** The wider of two scopes - used when merging grants. */
export function widest(a: Scope | null, b: Scope | null): Scope | null {
  if (!a) return b;
  if (!b) return a;
  return SCOPE_RANK[a] >= SCOPE_RANK[b] ? a : b;
}

type Grant = [module: string, action: string, scope: Scope];
const all = (module: string, actions: string[]): Grant[] => actions.map((a) => [module, a, "all"] as Grant);

/** Roles seeded into every new agency. All of them remain editable. */
export const DEFAULT_ROLES: { name: string; description: string; grants: Grant[] }[] = [
  {
    name: "Admin",
    description: "Full access to the agency workspace, including people, roles and settings.",
    grants: MODULES.flatMap((m) => all(m.key, m.actions)),
  },
  {
    name: "Account Manager",
    description: "Runs client work: brands, campaigns, projects, sprints, assignments and approvals.",
    grants: [
      ...all("tasks", ["view", "create", "edit", "delete"]),
      ...all("projects", ["view", "create", "edit"]),
      ...all("sprints", ["manage"]),
      ...all("campaigns", ["view", "create", "edit", "delete"]),
      ...all("clients", ["view", "create", "edit"]),
      ...all("approvals", ["view", "approve"]),
      ...all("reports", ["view"]),
      ...all("employees", ["view"]),
    ],
  },
  {
    name: "Employee",
    description: "Sees their own work and the projects they belong to; updates progress and submits for approval.",
    grants: [
      ["tasks", "view", "member"],
      ["tasks", "create", "own"],
      ["tasks", "edit", "own"],
      ["projects", "view", "member"],
      ["campaigns", "view", "all"],
      ["clients", "view", "all"],
      ["approvals", "view", "all"],
      ["employees", "view", "all"],
    ],
  },
];
