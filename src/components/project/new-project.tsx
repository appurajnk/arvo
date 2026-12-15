"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createProjectAction } from "@/app/actions/projects";
import { Button, Field } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";
import { ErrorNote, useAct } from "./use-act";

type Option = { id: string; name: string };

/** Suggests a key from the name: initials of the words, or the first letters of a single word. */
export function suggestKey(name: string): string {
  const words = name
    .replace(/[^a-zA-Z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "";
  const raw = words.length === 1 ? words[0]!.slice(0, 3) : words.map((w) => w[0]).join("");
  return raw.toUpperCase().slice(0, 6);
}

export function NewProjectButton({ users, clients, currentUserId }: { users: Option[]; clients: Option[]; currentUserId: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [leadId, setLeadId] = useState(currentUserId);
  const [members, setMembers] = useState<string[]>([]);
  const { pending, error, setError, act } = useAct();
  const router = useRouter();

  function reset(next: boolean) {
    setOpen(next);
    if (next) {
      setName("");
      setKey("");
      setKeyTouched(false);
      setLeadId(currentUserId);
      setMembers([]);
      setError(null);
    }
  }

  function submit(form: FormData) {
    act(
      () =>
        createProjectAction({
          name,
          key,
          description: String(form.get("description") ?? ""),
          clientId: String(form.get("clientId") ?? "") || null,
          leadId: leadId || null,
          memberIds: members,
        }),
      (data) => {
        setOpen(false);
        router.push(`/projects/${data.key}/backlog`);
      },
    );
  }

  return (
    <>
      <Button onClick={() => reset(true)}>
        <Plus size={16} aria-hidden /> New project
      </Button>
      <Modal open={open} onOpenChange={reset} title="New project" description="A project gets its own backlog, sprints and board. The default board columns can be changed later in Settings.">
        <form action={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <Field label="Project name" required hint="For example: FreshMart retainer, or Agency website.">
              <input
                className="field"
                required
                maxLength={80}
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!keyTouched) setKey(suggestKey(e.target.value));
                }}
              />
            </Field>
            <Field label="Key" required help="projectKey" hint="2-6 letters. Cannot be changed later.">
              <input
                className="field uppercase"
                required
                minLength={2}
                maxLength={6}
                pattern="[A-Za-z]{2,6}"
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(e) => {
                  setKeyTouched(true);
                  setKey(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 6));
                }}
              />
            </Field>
          </div>
          <Field label="Description" hint="Optional. What this project is for.">
            <textarea name="description" className="field min-h-[72px]" maxLength={2000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Client brand" help="The brand this project is for. Leave as Internal for the agency's own work.">
              <select name="clientId" className="field" defaultValue="">
                <option value="">Internal (no client)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Project lead" help="projectLead">
              <select className="field" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Members" help="projectMembers" hint="The lead is always a member. You can add or remove people later in Settings.">
            <div className="scroll-thin grid max-h-44 gap-1 overflow-y-auto rounded-2xl bg-surface p-2 sm:grid-cols-2">
              {users.map((u) => {
                const isLead = u.id === leadId;
                return (
                  <label key={u.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-[13px] hover:bg-line">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--accent)]"
                      checked={isLead || members.includes(u.id)}
                      disabled={isLead}
                      onChange={(e) => setMembers((m) => (e.target.checked ? [...m, u.id] : m.filter((x) => x !== u.id)))}
                    />
                    <span className="truncate">{u.name}</span>
                    {isLead && <span className="ml-auto text-[11px] text-faint">Lead</span>}
                  </label>
                );
              })}
              {!users.length && <p className="px-2 py-3 text-[12.5px] text-faint">No active people in the agency yet.</p>}
            </div>
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating…" : "Create project"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
