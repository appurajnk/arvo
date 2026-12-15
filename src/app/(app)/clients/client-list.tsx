"use client";

import { Mail, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteClientAction, saveClientAction } from "@/app/actions/crm";
import { Badge, Button, EmptyState, Field } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";
import { InfoTip } from "@/components/ui/info-tip";
import type { Tone } from "@/lib/help";
import { cn } from "@/lib/cn";

export type ClientRow = {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  notes: string;
  projects: { key: string; name: string }[];
  activeCampaigns: number;
  openTasks: number;
  totalTasks: number;
};

const TONES: Tone[] = ["sky", "mint", "peach", "lilac", "butter", "rose"];

export function ClientList({ clients, canCreate, canEdit, canDelete }: { clients: ClientRow[]; canCreate: boolean; canEdit: boolean; canDelete: boolean }) {
  const [editing, setEditing] = useState<ClientRow | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const current = editing && editing !== "new" ? editing : null;

  function submit(form: FormData) {
    setError(null);
    const get = (k: string) => String(form.get(k) ?? "");
    start(async () => {
      const res = await saveClientAction(current?.id ?? null, { name: get("name"), contactName: get("contactName"), email: get("email"), phone: get("phone"), notes: get("notes") });
      if (!res.ok) return setError(res.error);
      setEditing(null);
      router.refresh();
    });
  }

  function remove(c: ClientRow) {
    if (!window.confirm(`Delete the brand "${c.name}"? This cannot be undone.`)) return;
    setError(null);
    start(async () => {
      const res = await deleteClientAction(c.id);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  }

  const addButton = canCreate ? (
    <Button onClick={() => { setError(null); setEditing("new"); }}>
      <Plus size={16} aria-hidden /> Add client brand
    </Button>
  ) : null;

  return (
    <div>
      {clients.length > 0 && <div className="mb-4 flex justify-end">{addButton}</div>}
      {error && !editing && (
        <p role="alert" className="tone-rose mb-4 rounded-2xl px-4 py-2.5 text-[13px] font-medium">
          {error}
        </p>
      )}

      {clients.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clients.map((c, i) => (
            <article key={c.id} className={cn("flex flex-col rounded-3xl p-5", `tone-${TONES[i % TONES.length]}`)}>
              <div className="flex items-start gap-2">
                <h2 className="min-w-0 flex-1 text-balance text-[18px] font-semibold leading-snug text-ink">{c.name}</h2>
                {canEdit && (
                  <button type="button" aria-label={`Edit ${c.name}`} className="rounded-full p-2 hover:bg-black/10" onClick={() => { setError(null); setEditing(c); }}>
                    <Pencil size={15} />
                  </button>
                )}
                {canDelete && (
                  <button type="button" aria-label={`Delete ${c.name}`} className="rounded-full p-2 hover:bg-black/10" disabled={pending} onClick={() => remove(c)}>
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              <p className="mt-1 text-[13px] font-medium">{c.contactName || "No contact added"}</p>
              <div className="mt-1 space-y-0.5 text-[12.5px] opacity-85">
                {c.email && (
                  <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 hover:underline">
                    <Mail size={12} aria-hidden /> <span className="truncate">{c.email}</span>
                  </a>
                )}
                {c.phone && (
                  <a href={`tel:${c.phone.replace(/\s+/g, "")}`} className="flex items-center gap-1.5 hover:underline">
                    <Phone size={12} aria-hidden /> {c.phone}
                  </a>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    ["Open tasks", c.openTasks, "Tasks for this brand that are not done yet."],
                    ["All tasks", c.totalTasks, "Every task ever created for this brand."],
                    ["Live campaigns", c.activeCampaigns, "Campaigns for this brand with status Active."],
                  ] as const
                ).map(([label, value, help]) => (
                  <div key={label} className="rounded-2xl bg-black/[0.06] px-2 py-2.5">
                    <dd className="font-display text-[22px] font-semibold leading-none tabular-nums text-ink">{value}</dd>
                    <dt className="mt-1 flex items-center justify-center gap-1 text-[11px] opacity-80">
                      {label} <InfoTip help={help} className="!text-current opacity-70" />
                    </dt>
                  </div>
                ))}
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {c.projects.length ? (
                  c.projects.map((p) => (
                    <Link key={p.key} href={`/projects/${p.key}/backlog`} title={`Open project ${p.name}`}>
                      <Badge tone="sand" className="hover:opacity-80">
                        {p.key} · {p.name}
                      </Badge>
                    </Link>
                  ))
                ) : (
                  <span className="text-[12px] opacity-75">No project yet - create one under Projects to plan work.</span>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No client brands yet" action={addButton}>
          A client brand is a company your agency does promotional work for. Add one, then create a project and campaigns for it.
        </EmptyState>
      )}

      <Modal open={editing !== null} onOpenChange={(v) => !v && setEditing(null)} title={current ? `Edit ${current.name}` : "Add client brand"} description="Contact details are for your team's reference only; clients do not get a login.">
        <form action={submit} className="grid gap-4 sm:grid-cols-2" key={current?.id ?? "new"}>
          <Field label="Brand name" required className="sm:col-span-2" help="The name of the client company or brand, as your team refers to it.">
            <input name="name" className="field" required maxLength={120} defaultValue={current?.name} autoFocus />
          </Field>
          <Field label="Primary contact" help="The person at the client you usually deal with.">
            <input name="contactName" className="field" maxLength={120} defaultValue={current?.contactName} />
          </Field>
          <Field label="Phone">
            <input name="phone" type="tel" className="field" maxLength={40} defaultValue={current?.phone} />
          </Field>
          <Field label="Email" className="sm:col-span-2">
            <input name="email" type="email" className="field" maxLength={160} defaultValue={current?.email} />
          </Field>
          <Field label="Notes" className="sm:col-span-2" hint="Anything useful: billing terms, brand guidelines link, preferences.">
            <textarea name="notes" rows={3} className="field" maxLength={2000} defaultValue={current?.notes} />
          </Field>
          {error && (
            <p role="alert" className="tone-rose rounded-2xl px-4 py-2 text-[13px] font-medium sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="soft" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
