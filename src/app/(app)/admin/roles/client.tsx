"use client";

import { useMemo, useState } from "react";
import { createRole, deleteRole, saveRolePermissions } from "@/app/actions/admin";
import { ConfirmButton, Notice, useAction } from "@/components/admin/kit";
import { Badge, Button, Card, EmptyState, Field, PageHeader, SectionTitle, TableWrap, Th } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { Modal } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { SCOPE, type Legend } from "@/lib/help";
import { ACTION_LABELS, MODULES, SCOPES, type Scope } from "@/lib/permissions";

type RoleRow = {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  members: number;
  permissions: { module: string; action: string; scope: string }[];
};

const ROLE_KIND: Legend = {
  system: { label: "Built in", tone: "lilac", help: "The Admin role. It always has full access and cannot be edited or deleted, so the agency can never be locked out." },
  custom: { label: "Editable", tone: "sky", help: "A role whose permissions you can change. It can be deleted once nobody holds it." },
};

const SCOPE_LEGEND = [{ title: "Scope", items: SCOPE }];
const ACTIONS = Object.keys(ACTION_LABELS);

const ACTION_HELP: Record<string, string> = {
  view: "See the records.",
  create: "Add new records.",
  edit: "Change existing records.",
  delete: "Remove records permanently.",
  approve: "Approve submitted work or request changes.",
  manage: "Full control of this area.",
};

/** "module:action" -> scope, for the grants a role holds. */
type Grants = Record<string, Scope>;

function toGrants(role: RoleRow): Grants {
  const g: Grants = {};
  if (role.isSystem) {
    for (const m of MODULES) for (const a of m.actions) g[`${m.key}:${a}`] = "all";
    return g;
  }
  for (const p of role.permissions) {
    const mod = MODULES.find((m) => m.key === p.module);
    if (!mod || !mod.actions.includes(p.action)) continue;
    g[`${p.module}:${p.action}`] = mod.scoped && (SCOPES as string[]).includes(p.scope) ? (p.scope as Scope) : "all";
  }
  return g;
}

function Matrix({ role, isOwnRole }: { role: RoleRow; isOwnRole: boolean }) {
  const initial = useMemo(() => toGrants(role), [role]);
  const [grants, setGrants] = useState<Grants>(initial);
  const { pending, msg, go, setMsg } = useAction();
  const readOnly = role.isSystem;
  const dirty = useMemo(() => {
    const a = Object.keys(initial);
    const b = Object.keys(grants);
    return a.length !== b.length || b.some((k) => initial[k] !== grants[k]);
  }, [initial, grants]);

  const toggle = (key: string, scoped: boolean, on: boolean) => {
    setMsg(null);
    setGrants((g) => {
      const next = { ...g };
      // A newly ticked scoped permission starts at the narrowest reach.
      if (on) next[key] = scoped ? "own" : "all";
      else delete next[key];
      return next;
    });
  };
  const setAll = (on: boolean) => {
    setMsg(null);
    const next: Grants = {};
    if (on) for (const m of MODULES) for (const a of m.actions) next[`${m.key}:${a}`] = "all";
    setGrants(next);
  };

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionTitle help="permissionMatrix" legends={SCOPE_LEGEND} className="!mb-1">
            Permissions for {role.name}
          </SectionTitle>
          {role.description && <p className="max-w-2xl text-[13px] text-muted">{role.description}</p>}
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
              Tick all
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAll(false)}>
              Clear all
            </Button>
          </div>
        )}
      </div>

      {readOnly && (
        <Card tone="lilac" className="mb-3 !p-4">
          <p className="text-[13px]">
            <b>{role.name} always has full access</b> to everything in this agency, with scope All. It is shown here for reference and cannot be changed, so nobody can accidentally lock the agency out of its own settings.
          </p>
        </Card>
      )}
      {!readOnly && isOwnRole && (
        <Card tone="butter" className="mb-3 !p-4">
          <p className="text-[13px]">
            <b>This is the role you are signed in with.</b> If you untick &quot;Roles &amp; permissions: Manage&quot; and save, you will lose access to this screen.
          </p>
        </Card>
      )}

      <TableWrap>
        <table className="w-full min-w-[860px] text-[13.5px]">
          <thead>
            <tr>
              <Th help="An area of the app. The (i) beside each one says what it covers.">Area</Th>
              {ACTIONS.map((a) => (
                <Th key={a} help={ACTION_HELP[a]} className="!text-center">
                  {ACTION_LABELS[a]}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.key} className="[&>td]:px-3 [&>td]:py-2.5 [&>td]:align-top">
                <td className="min-w-[170px]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {m.label}
                    <InfoTip help={m.help} legends={m.scoped ? SCOPE_LEGEND : undefined} label={`About ${m.label}`} />
                  </span>
                  <span className="text-[11.5px] text-faint">{m.scoped ? "Each permission has a scope" : "Applies to all records"}</span>
                </td>
                {ACTIONS.map((a) => {
                  if (!m.actions.includes(a)) {
                    return (
                      <td key={a} className="text-center text-faint" aria-label={`${ACTION_LABELS[a]} does not apply to ${m.label}`}>
                        -
                      </td>
                    );
                  }
                  const key = `${m.key}:${a}`;
                  const scope = grants[key];
                  const on = scope !== undefined;
                  return (
                    <td key={a} className="text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        <input
                          type="checkbox"
                          className="h-[18px] w-[18px] accent-[var(--accent)]"
                          aria-label={`${m.label}: ${ACTION_LABELS[a]}`}
                          checked={on}
                          disabled={readOnly}
                          onChange={(e) => toggle(key, m.scoped, e.target.checked)}
                        />
                        {m.scoped && on && (
                          <select
                            className="field !w-[104px] !rounded-full !py-1 !pl-3 text-[12px] font-semibold"
                            style={{ backgroundColor: `var(--${SCOPE[scope]?.tone ?? "sand"})`, color: `var(--${SCOPE[scope]?.tone ?? "sand"}-ink)` }}
                            aria-label={`${m.label}: ${ACTION_LABELS[a]} scope`}
                            title={SCOPE[scope]?.help}
                            value={scope}
                            disabled={readOnly}
                            onChange={(e) => {
                              setMsg(null);
                              setGrants((g) => ({ ...g, [key]: e.target.value as Scope }));
                            }}
                          >
                            {SCOPES.map((s) => (
                              <option key={s} value={s}>
                                {SCOPE[s]?.label ?? s}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      {!readOnly && (
        <div className="mt-4 space-y-3">
          <Notice msg={msg} />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={pending || !dirty}
              onClick={() =>
                go(
                  () => saveRolePermissions(role.id, Object.entries(grants).map(([k, scope]) => ({ module: k.split(":")[0]!, action: k.split(":")[1]!, scope }))),
                  `Permissions for ${role.name} saved. People using this role get them on their next page load.`,
                )
              }
            >
              {pending ? "Saving…" : "Save permissions"}
            </Button>
            {dirty && !pending && (
              <>
                <Button variant="ghost" onClick={() => setGrants(initial)}>
                  Undo changes
                </Button>
                <span className="text-[12.5px] text-muted">You have unsaved changes.</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function RolesClient({ roles, activeRoleName }: { roles: RoleRow[]; activeRoleName: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(roles.find((r) => !r.isSystem)?.id ?? roles[0]?.id ?? null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const create = useAction();
  const remove = useAction();
  const selected = roles.find((r) => r.id === selectedId) ?? roles[0] ?? null;

  const openCreate = () => {
    setDraft({ name: "", description: "" });
    create.setMsg(null);
    setCreating(true);
  };

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        help="roles"
        legends={[
          { title: "Scope", items: SCOPE },
          { title: "Role kinds", items: ROLE_KIND },
        ]}
        subtitle="Choose a role to see and change what it may do."
      >
        <Button onClick={openCreate}>New role</Button>
      </PageHeader>

      {roles.length === 0 || !selected ? (
        <EmptyState title="No roles yet" action={<Button onClick={openCreate}>New role</Button>}>
          A role is a named set of permissions, such as Designer or Account Manager. Create one with New role, tick what it may do, then give it to people on the Employees screen.
        </EmptyState>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
          <div>
            <SectionTitle help="Every role in this agency. The number is how many people hold the role. Select one to edit its permissions." legends={[{ title: "Role kinds", items: ROLE_KIND }]}>
              Roles
            </SectionTitle>
            <ul className="space-y-2">
              {roles.map((r) => {
                const active = r.id === selected.id;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        remove.setMsg(null);
                        setSelectedId(r.id);
                      }}
                      className={cn("press w-full rounded-3xl p-4 text-left transition-[background] duration-150", active ? "tone-sky" : "bg-surface hover:bg-line")}
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[15px] font-semibold">{r.name}</span>
                        {r.isSystem && <Badge tone="lilac">Built in</Badge>}
                        <span className="ml-auto text-[12px] font-semibold tabular-nums opacity-75">
                          {r.members} {r.members === 1 ? "person" : "people"}
                        </span>
                      </span>
                      <span className="mt-1 block text-[12.5px] opacity-80">{r.description || "No description."}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {!selected.isSystem && (
              <div className="mt-4 space-y-2">
                <ConfirmButton
                  size="sm"
                  label={remove.pending ? "Deleting…" : `Delete ${selected.name}`}
                  disabled={remove.pending || selected.members > 0}
                  title={`Delete the ${selected.name} role?`}
                  body="The role and its permissions are removed permanently. Nobody holds this role, so no one loses access."
                  confirmLabel="Delete role"
                  onConfirm={() =>
                    remove.go(() => deleteRole(selected.id), () => {
                      setSelectedId(null);
                    })
                  }
                />
                {selected.members > 0 && (
                  <p className="text-[12px] text-faint">
                    A role can only be deleted when nobody holds it. Remove it from {selected.members === 1 ? "the 1 person" : `the ${selected.members} people`} who have it on the Employees screen first.
                  </p>
                )}
                <Notice msg={remove.msg} />
              </div>
            )}
          </div>

          <Matrix key={selected.id} role={selected} isOwnRole={selected.name === activeRoleName} />
        </div>
      )}

      <Modal open={creating} onOpenChange={setCreating} title="New role" description="The role starts with no permissions. After creating it, tick what it may do and save.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.go(() => createRole(draft), (d) => {
              setCreating(false);
              setSelectedId(d.id);
            });
          }}
        >
          <Field label="Role name" required help="A short name people will recognise when choosing a role at sign-in, for example Designer or Finance. Must be unique in this agency.">
            <input className="field" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required maxLength={60} autoFocus />
          </Field>
          <Field label="Description" help="One sentence on who this role is for. Shown in the role list and when inviting employees.">
            <textarea className="field" rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={300} />
          </Field>
          <Notice msg={create.msg} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.pending}>
              {create.pending ? "Creating…" : "Create role"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
