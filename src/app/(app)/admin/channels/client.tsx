"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { addChannel, deleteChannel, moveChannel, updateChannel } from "@/app/actions/admin";
import { ConfirmButton, Notice, useAction } from "@/components/admin/kit";
import { Badge, Button, EmptyState, Field, PageHeader, TableWrap, Th } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";
import { CHANNEL_KIND } from "@/lib/help";

type Kind = "DIGITAL" | "OFFLINE";
type ChannelRow = { id: string; name: string; kind: Kind; tasks: number };

const KIND_LEGEND = [{ title: "Channel kind", items: CHANNEL_KIND }];

export function ChannelsClient({ channels }: { channels: ChannelRow[] }) {
  // null = closed, "new" = adding, otherwise the channel being edited
  const [target, setTarget] = useState<ChannelRow | "new" | null>(null);
  const [draft, setDraft] = useState<{ name: string; kind: Kind }>({ name: "", kind: "DIGITAL" });
  const form = useAction();
  const row = useAction();

  const openNew = () => {
    setDraft({ name: "", kind: "DIGITAL" });
    form.setMsg(null);
    setTarget("new");
  };
  const openEdit = (c: ChannelRow) => {
    setDraft({ name: c.name, kind: c.kind });
    form.setMsg(null);
    setTarget(c);
  };
  const editing = target !== null && target !== "new" ? target : null;

  return (
    <>
      <PageHeader title="Channels" help="channels" legends={KIND_LEGEND} subtitle="The list people choose from when saying where a piece of work will appear. The order here is the order in the task form.">
        <Button onClick={openNew}>Add channel</Button>
      </PageHeader>

      {channels.length === 0 ? (
        <EmptyState title="No channels yet" action={<Button onClick={openNew}>Add channel</Button>}>
          A channel is where promotional work appears - for example Social Media, Paid Ads or Outdoor / Print. Tasks can be tagged with one so work can be filtered and reported by channel. Use Add channel to create the first one.
        </EmptyState>
      ) : (
        <>
          <Notice msg={row.msg} className="mb-3" />
          <TableWrap>
            <table className="w-full min-w-[640px] text-[13.5px]">
              <thead>
                <tr>
                  <Th help="Move a channel up or down. The top channel is listed first in the task form.">Order</Th>
                  <Th>Channel</Th>
                  <Th help="Whether the channel is online or physical." legends={KIND_LEGEND}>
                    Kind
                  </Th>
                  <Th help="How many tasks are tagged with this channel. Deleting the channel leaves those tasks in place with no channel.">Tasks</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {channels.map((c, i) => (
                  <tr key={c.id} className="hover:bg-bg [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl [&>td]:px-3 [&>td]:py-2 [&>td]:align-middle">
                    <td className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="sm" className="!w-8 !px-0" aria-label={`Move ${c.name} up`} disabled={i === 0 || row.pending} onClick={() => row.go(() => moveChannel(c.id, "up"))}>
                          <ArrowUp size={15} aria-hidden />
                        </Button>
                        <Button variant="ghost" size="sm" className="!w-8 !px-0" aria-label={`Move ${c.name} down`} disabled={i === channels.length - 1 || row.pending} onClick={() => row.go(() => moveChannel(c.id, "down"))}>
                          <ArrowDown size={15} aria-hidden />
                        </Button>
                      </span>
                    </td>
                    <td className="font-semibold">{c.name}</td>
                    <td>
                      <Badge tone={CHANNEL_KIND[c.kind]?.tone}>{CHANNEL_KIND[c.kind]?.label ?? c.kind}</Badge>
                    </td>
                    <td className="tabular-nums">{c.tasks}</td>
                    <td>
                      <span className="flex flex-wrap justify-end gap-2">
                        <Button variant="soft" size="sm" aria-label={`Edit ${c.name}`} onClick={() => openEdit(c)}>
                          Edit
                        </Button>
                        <ConfirmButton
                          size="sm"
                          label="Delete"
                          ariaLabel={`Delete ${c.name}`}
                          disabled={row.pending}
                          title={`Delete the ${c.name} channel?`}
                          body={
                            c.tasks > 0
                              ? `${c.tasks} ${c.tasks === 1 ? "task is" : "tasks are"} tagged with this channel. ${c.tasks === 1 ? "It is" : "They are"} kept, but will show no channel. This cannot be undone.`
                              : "No tasks use this channel. This cannot be undone."
                          }
                          confirmLabel="Delete channel"
                          onConfirm={() => row.go(() => deleteChannel(c.id), `${c.name} deleted.`)}
                        />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </>
      )}

      <Modal open={target !== null} onOpenChange={(o) => !o && setTarget(null)} title={editing ? `Edit ${editing.name}` : "Add channel"}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const id = editing?.id;
            form.go(() => (id ? updateChannel(id, draft) : addChannel(draft)), () => {
              setTarget(null);
            });
          }}
        >
          <Field label="Channel name" required help="What people see in the channel list on a task, for example Social Media. Must be unique in this agency." hint={editing && editing.tasks > 0 ? `Renaming also changes the name shown on the ${editing.tasks} ${editing.tasks === 1 ? "task" : "tasks"} already tagged with it.` : undefined}>
            <input className="field" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required maxLength={60} autoFocus />
          </Field>
          <Field label="Kind" help="Whether this channel is online or physical. Shown as a coloured badge next to the channel." legends={KIND_LEGEND}>
            <select className="field" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}>
              <option value="DIGITAL">Digital - online</option>
              <option value="OFFLINE">Offline - physical</option>
            </select>
          </Field>
          <Notice msg={form.msg} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.pending}>
              {form.pending ? "Saving…" : editing ? "Save changes" : "Add channel"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
