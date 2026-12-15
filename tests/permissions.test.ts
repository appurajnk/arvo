import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES, MODULES, can, canOnProject, canOnTask, projectViewWhere, taskViewWhere, toPerms, widest, type Actor } from "@/lib/permissions";

const role = (name: string) => toPerms(DEFAULT_ROLES.find((r) => r.name === name)!.grants.map(([module, action, scope]) => ({ module, action, scope })));
const actor = (name: string, memberProjectIds: string[] = []): Actor => ({ userId: "me", perms: role(name), memberProjectIds });

const mine = { assigneeId: "me", reporterId: "boss", projectId: "p1" };
const reported = { assigneeId: "other", reporterId: "me", projectId: null };
const teammate = { assigneeId: "other", reporterId: "boss", projectId: "p1" };
const elsewhere = { assigneeId: "other", reporterId: "boss", projectId: "p2" };
const standalone = { assigneeId: "other", reporterId: "boss", projectId: null };

describe("default roles", () => {
  it("Admin holds every action of every module", () => {
    const p = role("Admin");
    for (const m of MODULES) for (const a of m.actions) expect(can(p, m.key, a)).toBe(true);
  });

  it("Employee cannot manage people, roles, sprints or approve", () => {
    const p = role("Employee");
    expect(can(p, "employees", "manage")).toBe(false);
    expect(can(p, "roles", "manage")).toBe(false);
    expect(can(p, "sprints", "manage")).toBe(false);
    expect(can(p, "approvals", "approve")).toBe(false);
    expect(can(p, "tasks", "delete")).toBe(false);
  });

  it("Account Manager approves but does not manage roles", () => {
    const p = role("Account Manager");
    expect(can(p, "approvals", "approve")).toBe(true);
    expect(can(p, "roles", "manage")).toBe(false);
  });
});

describe("task scope", () => {
  it("member scope: own tasks and tasks in member projects, nothing else", () => {
    const a = actor("Employee", ["p1"]);
    expect(canOnTask(a, "view", mine)).toBe(true);
    expect(canOnTask(a, "view", reported)).toBe(true);
    expect(canOnTask(a, "view", teammate)).toBe(true);
    expect(canOnTask(a, "view", elsewhere)).toBe(false);
    expect(canOnTask(a, "view", standalone)).toBe(false);
  });

  it("own scope: only assigned or reported tasks are editable", () => {
    const a = actor("Employee", ["p1"]);
    expect(canOnTask(a, "edit", mine)).toBe(true);
    expect(canOnTask(a, "edit", reported)).toBe(true);
    expect(canOnTask(a, "edit", teammate)).toBe(false);
  });

  it("all scope reaches everything; a missing grant reaches nothing", () => {
    expect(canOnTask(actor("Admin"), "delete", elsewhere)).toBe(true);
    expect(canOnTask(actor("Employee", ["p1"]), "delete", mine)).toBe(false);
  });

  it("builds matching database filters", () => {
    expect(taskViewWhere(actor("Admin"))).toEqual({});
    expect(taskViewWhere(actor("Employee", ["p1"]))).toEqual({ OR: [{ assigneeId: "me" }, { reporterId: "me" }, { projectId: { in: ["p1"] } }] });
    expect(taskViewWhere({ userId: "me", perms: {}, memberProjectIds: [] })).toBeNull();
    expect(taskViewWhere({ userId: "me", perms: { "tasks:view": "own" }, memberProjectIds: ["p1"] })).toEqual({ OR: [{ assigneeId: "me" }, { reporterId: "me" }] });
  });
});

describe("project scope", () => {
  it("member scope sees member projects and ones they lead", () => {
    const a = actor("Employee", ["p1"]);
    expect(canOnProject(a, "view", { id: "p1", leadId: "x" })).toBe(true);
    expect(canOnProject(a, "view", { id: "p9", leadId: "me" })).toBe(true);
    expect(canOnProject(a, "view", { id: "p2", leadId: "x" })).toBe(false);
    expect(canOnProject(a, "edit", { id: "p1", leadId: "x" })).toBe(false);
  });

  it("own scope means projects the user leads", () => {
    const a: Actor = { userId: "me", perms: { "projects:view": "own" }, memberProjectIds: ["p1"] };
    expect(canOnProject(a, "view", { id: "p1", leadId: "x" })).toBe(false);
    expect(canOnProject(a, "view", { id: "p1", leadId: "me" })).toBe(true);
    expect(projectViewWhere(a)).toEqual({ leadId: "me" });
  });
});

describe("persona isolation", () => {
  it("only the active role's grants apply - they are not merged", () => {
    // The same person as Employee cannot approve, even though they also hold Account Manager.
    expect(can(role("Employee"), "approvals", "approve")).toBe(false);
    expect(can(role("Account Manager"), "approvals", "approve")).toBe(true);
  });

  it("unknown scope values fall back safely and widest picks the broader scope", () => {
    expect(toPerms([{ module: "tasks", action: "view", scope: "bogus" }])["tasks:view"]).toBe("all");
    expect(widest("own", "member")).toBe("member");
    expect(widest(null, "own")).toBe("own");
    expect(widest("all", "member")).toBe("all");
  });
});
