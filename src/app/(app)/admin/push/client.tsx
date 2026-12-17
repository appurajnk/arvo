"use client";

import { useState } from "react";
import { clearPushTokenAction, savePushSettingsAction } from "@/app/actions/push";
import { Check, Notice, useAction } from "@/components/admin/kit";
import { Avatar, Badge, Button, Card, Field, SectionTitle, TableWrap, Th } from "@/components/ui/core";
import type { PushKind } from "@/lib/push";

type Values = { enabled: boolean; serverUrl: string; accessToken: string } & Record<PushKind, boolean>;
type Person = { id: string; name: string; email: string; state: "none" | "on" | "off" };

const STATE = {
  on: { label: "Connected", tone: "mint", help: "This person set up their phone and has push switched on." },
  off: { label: "Switched off", tone: "butter", help: "This person set up their phone but turned push off for themselves." },
  none: { label: "Not set up", tone: "sand", help: "This person has not connected a phone yet." },
} as const;

export function PushSettingsForm({ values, hasToken, kinds, people }: { values: Values; hasToken: boolean; kinds: { key: PushKind; label: string; help: string }[]; people: Person[] }) {
  const [v, setV] = useState<Values>({ ...values, accessToken: "" });
  const { pending, msg, go } = useAction();
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((s) => ({ ...s, [k]: value }));
  const connected = people.filter((p) => p.state === "on").length;

  return (
    <div className="max-w-3xl space-y-5">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          go(() => savePushSettingsAction(v), () => {
            set("accessToken", "");
            return { ok: true, text: "Phone notification settings saved." };
          });
        }}
      >
        <Card>
          <SectionTitle help="pushAdmin">Delivery</SectionTitle>
          <div className="space-y-4">
            <Check checked={v.enabled} onChange={(x) => set("enabled", x)}>
              <b>Send notifications to phones</b>
              <span className="block text-[12.5px] text-muted">When off, nothing is sent to any phone. In-app notifications and email are not affected.</span>
            </Check>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="ntfy server" help="pushServer" hint="Leave as https://ntfy.sh unless your agency runs its own ntfy server.">
                <input className="field" type="url" value={v.serverUrl} onChange={(e) => set("serverUrl", e.target.value)} placeholder="https://ntfy.sh" spellCheck={false} autoComplete="off" />
              </Field>
              <Field
                label="Access token"
                help="pushToken"
                hint={
                  hasToken ? (
                    <>
                      A token is saved. Leave empty to keep it.{" "}
                      <button type="button" className="font-semibold underline" disabled={pending} onClick={() => go(() => clearPushTokenAction(), "Access token removed.")}>
                        Remove it
                      </button>
                    </>
                  ) : (
                    "Not needed for the public ntfy.sh server."
                  )
                }
              >
                <input className="field" type="password" value={v.accessToken} onChange={(e) => set("accessToken", e.target.value)} autoComplete="new-password" placeholder={hasToken ? "••••••••" : "tk_…"} />
              </Field>
            </div>
          </div>
        </Card>

        <Card>
          <SectionTitle help="Choose which kinds of alert reach phones. Everything still appears in each person's in-app Notifications list.">What is sent to phones</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {kinds.map((k) => (
              <Check key={k.key} checked={v[k.key]} onChange={(x) => set(k.key, x)} disabled={!v.enabled}>
                <b>{k.label}</b>
                <span className="block text-[12.5px] text-muted">{k.help}</span>
              </Check>
            ))}
          </div>
        </Card>

        <Notice msg={msg} />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </form>

      <section>
        <SectionTitle help={`Who will receive alerts on their phone. ${connected} of ${people.length} connected. Each person connects their own phone from their Notifications page - an admin cannot do it for them.`} legends={[{ title: "Phone status", items: STATE }]}>
          People ({connected} of {people.length} connected)
        </SectionTitle>
        <TableWrap>
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr>
                <Th>Person</Th>
                <Th>Email</Th>
                <Th help="Whether this person's phone is set up to receive alerts." legends={[{ title: "Phone status", items: STATE }]}>
                  Phone
                </Th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="[&>td]:px-3 [&>td]:py-2.5">
                  <td>
                    <span className="flex items-center gap-2 font-medium">
                      <Avatar name={p.name} /> {p.name}
                    </span>
                  </td>
                  <td className="text-muted">{p.email}</td>
                  <td>
                    <Badge tone={STATE[p.state].tone}>{STATE[p.state].label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </section>
    </div>
  );
}
