"use client";

import { useState } from "react";
import { inviteEmployee, updateEmployee } from "@/app/actions/admin";
import { Check, Notice, useAction } from "@/components/admin/kit";
import { Avatar, Badge, Button, EmptyState, Field, PageHeader, TableWrap, Th } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";
import type { Legend } from "@/lib/help";

export type Person = {
  id: string;
  name: string;
  email: string;
  department: string;
  designation: string;
  active: boolean;
  isPlatformAdmin: boolean;
  status: "active" | "invited" | "off";
  lastLogin: string;
  roles: { id: string; name: string; isSystem: boolean }[];
};

type RoleOption = { id: string; name: string; description: string; isSystem: boolean };

type Props = {
  people: Person[];
  roles: RoleOption[];
  canManage: boolean;
  canGrantSystem: boolean;
  selfId: string;
  timezone: string;
  statusLegend: Legend;
  roleLegend: Legend;
};

function RolePicker({ roles, value, onChange, held, canGrantSystem }: { roles: RoleOption[]; value: string[]; onChange: (v: string[]) => void; held: string[]; canGrantSystem: boolean }) {
  return (
    <div className="space-y-2 rounded-2xl bg-surface p-3">
      {roles.map((r) => {
        // The Admin role can only be handed out by an Admin; it can always be left as it is.
        const locked = r.isSystem && !canGrantSystem && !held.includes(r.id);
        return (
          <Check key={r.id} checked={value.includes(r.id)} disabled={locked} onChange={(on) => onChange(on ? [...value, r.id] : value.filter((x) => x !== r.id))}>
            <span className="font-semibold">{r.name}</span>
            {r.description && <span className="block text-[12px] text-muted">{r.description}</span>}
            {locked && <span className="block text-[12px] text-muted">Only someone signed in as {r.name} can give this role.</span>}
          </Check>
        );
      })}
    </div>
  );
}

export function EmployeesClient({ people, roles, canManage, canGrantSystem, selfId, timezone, statusLegend, roleLegend }: Props) {
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ name: "", email: "", department: "", designation: "", roleIds: [] as string[] });
  const [editing, setEditing] = useState<Person | null>(null);
  const [edit, setEdit] = useState({ name: "", department: "", designation: "", roleIds: [] as string[], active: true });
  const inviteAction = useAction();
  const editAction = useAction();

  const openInvite = () => {
    const fallback = roles.find((r) => r.name === "Employee") ?? roles.find((r) => !r.isSystem);
    setInvite({ name: "", email: "", department: "", designation: "", roleIds: fallback ? [fallback.id] : [] });
    inviteAction.setMsg(null);
    setInviting(true);
  };
  const openEdit = (p: Person) => {
    setEdit({ name: p.name, department: p.department, designation: p.designation, roleIds: p.roles.map((r) => r.id), active: p.active });
    editAction.setMsg(null);
    setEditing(p);
  };
  const isSelf = editing?.id === selfId;

  return (
    <>
      <PageHeader
        title="Employees"
        help="employees"
        legends={[
          { title: "Status", items: statusLegend },
          { title: "Roles", items: roleLegend },
        ]}
        subtitle="Everyone who can sign in to this agency, and the roles they hold."
      >
        {canManage && <Button onClick={openInvite}>Invite employee</Button>}
      </PageHeader>

      {people.length === 0 ? (
        <EmptyState title="Nobody in this agency yet" action={canManage ? <Button onClick={openInvite}>Invite employee</Button> : undefined}>
          An employee is a person who can sign in with their Google account and be given work. {canManage ? "Use Invite employee to add the first one - adding them is the invitation." : "Someone with permission to manage employees can invite people here."}
        </EmptyState>
      ) : (
        <TableWrap>
          <table className="w-full min-w-[860px] text-[13.5px]">
            <thead>
              <tr>
                <Th>Name</Th>
                <Th help="The Google account this person signs in with.">Email</Th>
                <Th help="designation">Designation</Th>
                <Th help="The team the person works in, for example Design. For information only - it does not affect permissions.">Department</Th>
                <Th help="roles" legends={[{ title: "Roles", items: roleLegend }]}>
                  Roles
                </Th>
                <Th help="Whether the person can sign in." legends={[{ title: "Status", items: statusLegend }]}>
                  Status
                </Th>
                <Th help={`The last time the person signed in with Google, in the ${timezone.replace(/_/g, " ")} time zone.`}>Last sign-in</Th>
                {canManage && <Th />}
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="hover:bg-bg [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl [&>td]:px-3 [&>td]:py-2.5 [&>td]:align-middle">
                  <td>
                    <span className="flex items-center gap-2.5">
                      <Avatar name={p.name} size={28} />
                      <span className="min-w-0 font-semibold">
                        {p.name}
                        {p.id === selfId && <span className="ml-1.5 font-normal text-faint">(you)</span>}
                      </span>
                    </span>
                  </td>
                  <td className="break-all text-muted">{p.email}</td>
                  <td>{p.designation || <span className="text-faint">-</span>}</td>
                  <td>{p.department || <span className="text-faint">-</span>}</td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {p.roles.map((r) => (
                        <Badge key={r.id} tone={r.isSystem ? "lilac" : "sky"}>
                          {r.name}
                        </Badge>
                      ))}
                    </span>
                  </td>
                  <td>
                    <Badge tone={statusLegend[p.status]?.tone}>{statusLegend[p.status]?.label}</Badge>
                  </td>
                  <td className="whitespace-nowrap tabular-nums text-muted">{p.lastLogin || <span className="text-faint">Never</span>}</td>
                  {canManage && (
                    <td className="text-right">
                      <Button variant="soft" size="sm" aria-label={`Edit ${p.name}`} onClick={() => openEdit(p)}>
                        Edit
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}

      <Modal open={inviting} onOpenChange={setInviting} title="Invite employee" description="Adding a person here is their invitation. They sign in with Google - there is no password to set.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (invite.roleIds.length === 0) {
              inviteAction.setMsg({ ok: false, text: "Choose at least one role." });
              return;
            }
            inviteAction.go(() => inviteEmployee(invite), () => {
              setInviting(false);
            });
          }}
        >
          <Field label="Full name" required help="How the person appears in assignee lists, comments and notifications.">
            <input className="field" value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} required maxLength={120} autoFocus />
          </Field>
          <Field label="Google email" required help="inviteEmail" hint="Must be exactly the Google account they will sign in with.">
            <input className="field" type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} required maxLength={200} autoComplete="off" spellCheck={false} placeholder="name@youragency.com" />
          </Field>
          <Field label="Designation" help="designation">
            <input className="field" value={invite.designation} onChange={(e) => setInvite({ ...invite, designation: e.target.value })} maxLength={120} placeholder="e.g. Senior Designer" />
          </Field>
          <Field label="Department" help="Optional. The team the person works in, for example Design or Account Management.">
            <input className="field" value={invite.department} onChange={(e) => setInvite({ ...invite, department: e.target.value })} maxLength={120} />
          </Field>
          <Field label="Roles" required help="multiRole" hint="Tick one or more. Each role's permissions are set on the Roles & permissions screen.">
            <RolePicker roles={roles} value={invite.roleIds} onChange={(roleIds) => setInvite({ ...invite, roleIds })} held={[]} canGrantSystem={canGrantSystem} />
          </Field>
          <Notice msg={inviteAction.msg} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" onClick={() => setInviting(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={inviteAction.pending}>
              {inviteAction.pending ? "Inviting…" : "Invite"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing ? `Edit ${editing.name}` : "Edit employee"} description={editing?.email}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing) return;
            const userId = editing.id;
            editAction.go(() => updateEmployee({ userId, ...edit }), () => {
              setEditing(null);
            });
          }}
        >
          <Field label="Full name" required help="How the person appears in assignee lists, comments and notifications.">
            <input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required maxLength={120} />
          </Field>
          <Field label="Designation" help="designation">
            <input className="field" value={edit.designation} onChange={(e) => setEdit({ ...edit, designation: e.target.value })} maxLength={120} placeholder="e.g. Senior Designer" />
          </Field>
          <Field label="Department" help="Optional. The team the person works in, for example Design or Account Management.">
            <input className="field" value={edit.department} onChange={(e) => setEdit({ ...edit, department: e.target.value })} maxLength={120} />
          </Field>
          <Field
            label="Roles"
            help="multiRole"
            hint={isSelf ? "You cannot remove your own last role." : "Unticking every role removes the person from this agency. Their past work is kept."}
          >
            <RolePicker roles={roles} value={edit.roleIds} onChange={(roleIds) => setEdit({ ...edit, roleIds })} held={editing?.roles.map((r) => r.id) ?? []} canGrantSystem={canGrantSystem} />
          </Field>
          <Field
            label="Sign-in"
            help="deactivate"
            hint={isSelf ? "You cannot deactivate your own account." : editing?.isPlatformAdmin ? "This person is a platform admin and cannot be deactivated from an agency." : "Untick to deactivate. Tick again later to reactivate."}
          >
            <Check checked={edit.active} disabled={isSelf || (editing?.isPlatformAdmin && edit.active)} onChange={(active) => setEdit({ ...edit, active })}>
              Active - this person can sign in
            </Check>
          </Field>
          <Notice msg={editAction.msg} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={editAction.pending}>
              {editAction.pending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
