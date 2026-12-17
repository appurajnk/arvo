"use client";

import { useState } from "react";
import {
  createOrganization,
  removeDemo,
  renameOrganization,
  saveAi,
  saveBranding,
  saveEmail,
  saveGoogle,
  saveStorage,
  saveWorkLimits,
  sendTestEmail,
  testAiConnection,
  testStorageConnection,
} from "@/app/actions/platform";
import { Check, ConfirmButton, Notice, useAction } from "@/components/admin/kit";
import { Badge, Button, Card, EmptyState, Field, SectionTitle, TableWrap, Th } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";

const SAVED_SECRET = "A secret is saved. Leave empty to keep it, or type a new one to replace it.";
const NO_SECRET = "Nothing is saved yet.";

const testMsg = (r: { ok: boolean; message: string }) => ({ ok: r.ok, text: r.message });

// ---------- Google sign-in ----------

export function GoogleForm({ clientId, hasSecret }: { clientId: string; hasSecret: boolean }) {
  const [id, setId] = useState(clientId);
  const [secret, setSecret] = useState("");
  const { pending, msg, go } = useAction();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        go(() => saveGoogle({ clientId: id, clientSecret: secret }), () => {
          setSecret("");
          return { ok: true, text: "Google sign-in details saved. They apply to the next sign-in." };
        });
      }}
    >
      <Field label="Google client ID" required help="The public identifier of your Google OAuth client. Looks like 1234567890-abc.apps.googleusercontent.com">
        <input className="field" value={id} onChange={(e) => setId(e.target.value)} required autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Google client secret" help="secretField" hint={hasSecret ? SAVED_SECRET : NO_SECRET} required={!hasSecret}>
        <input className="field" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} required={!hasSecret} autoComplete="new-password" placeholder={hasSecret ? "••••••••" : ""} />
      </Field>
      <Notice msg={msg} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

// ---------- File storage ----------

type StorageValues = { endpoint: string; region: string; bucket: string; accessKeyId: string; forcePathStyle: boolean };

export function StorageForm({ values, hasSecret }: { values: StorageValues; hasSecret: boolean }) {
  const [v, setV] = useState(values);
  const [secret, setSecret] = useState("");
  const save = useAction();
  const test = useAction();
  const set = <K extends keyof StorageValues>(k: K, value: StorageValues[K]) => setV((s) => ({ ...s, [k]: value }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        test.setMsg(null);
        save.go(() => saveStorage({ ...v, secretAccessKey: secret }), () => {
          setSecret("");
          return { ok: true, text: "Storage settings saved. Use Test connection to check them." };
        });
      }}
    >
      <Field label="Endpoint URL" help="storageEndpoint" hint="Cloudflare R2 needs this. Leave empty for Amazon S3.">
        <input className="field" value={v.endpoint} onChange={(e) => set("endpoint", e.target.value)} placeholder="https://<account-id>.r2.cloudflarestorage.com" autoComplete="off" spellCheck={false} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Region" help="storageRegion" hint="'auto' for Cloudflare R2.">
          <input className="field" value={v.region} onChange={(e) => set("region", e.target.value)} placeholder="auto" autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Bucket name" required help="The bucket uploaded files are written to. It must already exist - Arvo does not create it.">
          <input className="field" value={v.bucket} onChange={(e) => set("bucket", e.target.value)} required autoComplete="off" spellCheck={false} />
        </Field>
      </div>
      <Field label="Access key ID" required help="The ID half of an access key that may read, write and delete objects in this bucket.">
        <input className="field" value={v.accessKeyId} onChange={(e) => set("accessKeyId", e.target.value)} required autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Secret access key" help="secretField" hint={hasSecret ? SAVED_SECRET : NO_SECRET} required={!hasSecret}>
        <input className="field" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} required={!hasSecret} autoComplete="new-password" placeholder={hasSecret ? "••••••••" : ""} />
      </Field>
      <Field label="Address style" help="Path style puts the bucket name in the URL path instead of the host name. Needed by MinIO and some other S3-compatible services. Leave off for Amazon S3 and Cloudflare R2.">
        <Check checked={v.forcePathStyle} onChange={(x) => set("forcePathStyle", x)}>
          Force path-style addresses
        </Check>
      </Field>
      <Notice msg={save.msg} />
      <Notice msg={test.msg} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={save.pending}>
          {save.pending ? "Saving…" : "Save"}
        </Button>
        <Button
          variant="soft"
          disabled={test.pending || save.pending}
          onClick={() => {
            save.setMsg(null);
            test.go(testStorageConnection, testMsg);
          }}
        >
          {test.pending ? "Testing…" : "Test connection"}
        </Button>
      </div>
      <p className="text-[12px] text-faint">Test connection checks the saved values, so save your changes first.</p>
    </form>
  );
}

// ---------- Email ----------

type EmailValues = {
  provider: "none" | "smtp" | "sendgrid";
  fromName: string;
  fromEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
};

export function EmailForm({ values, has, adminEmail }: { values: EmailValues; has: { smtpPass: boolean; sendgridKey: boolean }; adminEmail: string }) {
  const [v, setV] = useState({ ...values, smtpPort: String(values.smtpPort) });
  const [smtpPass, setSmtpPass] = useState("");
  const [sendgridKey, setSendgridKey] = useState("");
  const [to, setTo] = useState(adminEmail);
  const save = useAction();
  const test = useAction();
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));
  const on = v.provider !== "none";
  return (
    <div className="space-y-5">
      <Card className="max-w-2xl">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            test.setMsg(null);
            save.go(() => saveEmail({ ...v, smtpPass, sendgridKey }), () => {
              setSmtpPass("");
              setSendgridKey("");
              return { ok: true, text: v.provider === "none" ? "Saved. Email is off - people still get in-app notifications." : "Email settings saved. Send a test email to check them." };
            });
          }}
        >
          <Field label="Email provider" help="Off: no emails are sent, only in-app notifications. SMTP: any mail server (Google Workspace, Outlook, Amazon SES, Mailgun…). SendGrid: SendGrid's API with an API key.">
            <select className="field" value={v.provider} onChange={(e) => set("provider", e.target.value as EmailValues["provider"])}>
              <option value="none">Off - in-app notifications only</option>
              <option value="smtp">SMTP server</option>
              <option value="sendgrid">SendGrid</option>
            </select>
          </Field>

          {on && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From name" help="The sender name people see in their inbox, for example your agency's name.">
                <input className="field" value={v.fromName} onChange={(e) => set("fromName", e.target.value)} placeholder="Arvo" />
              </Field>
              <Field label="From email" required help="emailFrom">
                <input className="field" type="email" value={v.fromEmail} onChange={(e) => set("fromEmail", e.target.value)} required placeholder="notifications@youragency.com" autoComplete="off" />
              </Field>
            </div>
          )}

          {v.provider === "smtp" && (
            <>
              <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                <Field label="SMTP host" required help="The mail server's address, for example smtp.gmail.com or email-smtp.ap-south-1.amazonaws.com.">
                  <input className="field" value={v.smtpHost} onChange={(e) => set("smtpHost", e.target.value)} required autoComplete="off" spellCheck={false} />
                </Field>
                <Field label="SMTP port" required help="Usually 587 (STARTTLS) or 465 (implicit TLS).">
                  <input className="field" type="number" min={1} max={65535} value={v.smtpPort} onChange={(e) => set("smtpPort", e.target.value)} required />
                </Field>
              </div>
              <Field label="Connection security" help="smtpSecure">
                <Check checked={v.smtpSecure} onChange={(x) => set("smtpSecure", x)}>
                  Use implicit TLS (port 465)
                </Check>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="SMTP username" help="The account used to log in to the mail server. Leave empty if the server needs no login.">
                  <input className="field" value={v.smtpUser} onChange={(e) => set("smtpUser", e.target.value)} autoComplete="off" spellCheck={false} />
                </Field>
                <Field label="SMTP password" help="secretField" hint={has.smtpPass ? SAVED_SECRET : NO_SECRET}>
                  <input className="field" type="password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} autoComplete="new-password" placeholder={has.smtpPass ? "••••••••" : ""} />
                </Field>
              </div>
            </>
          )}

          {v.provider === "sendgrid" && (
            <Field label="SendGrid API key" help="secretField" hint={has.sendgridKey ? SAVED_SECRET : "Nothing is saved yet. Create a key with 'Mail Send' access in SendGrid."} required={!has.sendgridKey}>
              <input className="field" type="password" value={sendgridKey} onChange={(e) => setSendgridKey(e.target.value)} required={!has.sendgridKey} autoComplete="new-password" placeholder={has.sendgridKey ? "••••••••" : "SG.…"} />
            </Field>
          )}

          <Notice msg={save.msg} />
          <Button type="submit" disabled={save.pending}>
            {save.pending ? "Saving…" : "Save"}
          </Button>
        </form>
      </Card>

      <Card tone="sky" className="max-w-2xl">
        <SectionTitle help="Sends one email straight away using the saved settings, so you can confirm they work. Save your changes first.">Send a test email</SectionTitle>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.setMsg(null);
            test.go(() => sendTestEmail(to), testMsg);
          }}
        >
          <Field label="Send test to" help="Any address you can check. Defaults to your own.">
            <input className="field" type="email" value={to} onChange={(e) => setTo(e.target.value)} required autoComplete="off" />
          </Field>
          <Notice msg={test.msg} />
          <Button type="submit" variant="soft" disabled={test.pending || save.pending}>
            {test.pending ? "Sending…" : "Send test email"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

// ---------- AI ----------

export function AiForm({ model, hasKey, models }: { model: string; hasKey: boolean; models: { id: string; label: string }[] }) {
  const [m, setM] = useState(models.some((x) => x.id === model) ? model : (models[0]?.id ?? ""));
  const [key, setKey] = useState("");
  const save = useAction();
  const test = useAction();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        test.setMsg(null);
        save.go(() => saveAi({ apiKey: key, model: m }), () => {
          setKey("");
          return { ok: true, text: "AI settings saved." };
        });
      }}
    >
      <Field label="Anthropic API key" help="secretField" hint={hasKey ? SAVED_SECRET : "Nothing is saved yet. Create a key in the Anthropic Console."}>
        <input className="field" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="new-password" placeholder={hasKey ? "••••••••" : "sk-ant-…"} />
      </Field>
      <Field label="Model" help="The Claude model future AI features will use. More capable models cost more per request.">
        <select className="field" value={m} onChange={(e) => setM(e.target.value)}>
          {models.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </Field>
      <Notice msg={save.msg} />
      <Notice msg={test.msg} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={save.pending}>
          {save.pending ? "Saving…" : "Save"}
        </Button>
        <Button
          variant="soft"
          disabled={test.pending || save.pending}
          onClick={() => {
            save.setMsg(null);
            test.go(testAiConnection, testMsg);
          }}
        >
          {test.pending ? "Testing…" : "Test connection"}
        </Button>
      </div>
      <p className="text-[12px] text-faint">Test connection sends one very small request with the saved key and model, so save your changes first.</p>
    </form>
  );
}

// ---------- Branding, locale, reminders ----------

type BrandingValues = {
  appName: string;
  agencyName: string;
  logoUrl: string;
  accent: string;
  currency: string;
  timezone: string;
  daysBefore: number;
  notifyOverdue: boolean;
};

const CURRENCY_LABELS: [string, string][] = [
  ["INR", "INR - Indian rupee (₹)"],
  ["USD", "USD - US dollar ($)"],
  ["EUR", "EUR - Euro (€)"],
  ["GBP", "GBP - British pound (£)"],
  ["AED", "AED - UAE dirham"],
  ["SGD", "SGD - Singapore dollar"],
  ["AUD", "AUD - Australian dollar"],
];

export function BrandingForm({ values, timezones }: { values: BrandingValues; timezones: string[] }) {
  const [v, setV] = useState({ ...values, daysBefore: String(values.daysBefore) });
  const { pending, msg, go } = useAction();
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));
  const accentOk = /^#[0-9a-fA-F]{6}$/.test(v.accent);
  return (
    <form
      className="max-w-2xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        go(() => saveBranding(v), "Branding, locale and reminder settings saved.");
      }}
    >
      <Card>
        <SectionTitle help="branding">Branding</SectionTitle>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="App name" required help="Shown in the sidebar and the browser tab. Default: Arvo.">
              <input className="field" value={v.appName} onChange={(e) => set("appName", e.target.value)} required maxLength={60} />
            </Field>
            <Field label="Agency name" help="Shown under the app name in the sidebar. Leave empty to show the agency's own name.">
              <input className="field" value={v.agencyName} onChange={(e) => set("agencyName", e.target.value)} maxLength={120} />
            </Field>
          </div>
          <Field label="Logo URL" help="A web address of a square image (PNG or SVG) shown next to the app name. Leave empty to show no logo." hint="Must start with https://">
            <input className="field" type="url" value={v.logoUrl} onChange={(e) => set("logoUrl", e.target.value)} placeholder="https://youragency.com/logo.png" autoComplete="off" spellCheck={false} />
          </Field>
          <Field label="Accent colour" help="The highlight colour used for focus rings and selected items. Pick one with enough contrast against the off-white background." hint="A six-digit hex colour, for example #5B6CFF.">
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Pick accent colour"
                className="h-10 w-12 shrink-0 cursor-pointer rounded-xl bg-field p-1"
                value={accentOk ? v.accent : "#5b6cff"}
                onChange={(e) => set("accent", e.target.value)}
              />
              <input className="field max-w-[160px]" value={v.accent} onChange={(e) => set("accent", e.target.value)} pattern="#[0-9a-fA-F]{6}" required spellCheck={false} aria-label="Accent colour hex value" />
            </div>
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle help="locale">Locale</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Currency" help="Used to show campaign budgets. Changing it does not convert amounts already entered.">
            <select className="field" value={v.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCY_LABELS.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Time zone" help="Decides when a day starts and ends for deadlines, 'overdue' and reminders, and how times are displayed.">
            <select className="field" value={v.timezone} onChange={(e) => set("timezone", e.target.value)}>
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle help="reminders">Deadline reminders</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Days before deadline" help="How many days before a task's deadline its assignee is reminded. 0 means on the day itself." hint="A whole number from 0 to 30.">
            <input className="field" type="number" min={0} max={30} step={1} value={v.daysBefore} onChange={(e) => set("daysBefore", e.target.value)} required />
          </Field>
          <Field label="Overdue alerts" help="When on, the assignee is also told once a task's deadline has passed and it is still not done.">
            <Check checked={v.notifyOverdue} onChange={(x) => set("notifyOverdue", x)}>
              Notify when a task becomes overdue
            </Check>
          </Field>
        </div>
      </Card>

      <Notice msg={msg} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save all"}
      </Button>
    </form>
  );
}

// ---------- Agencies ----------

type OrgRow = { id: string; name: string; slug: string; members: number; projects: number; created: string };

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export function OrgsPanel({ orgs }: { orgs: OrgRow[] }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [editing, setEditing] = useState<OrgRow | null>(null);
  const [editName, setEditName] = useState("");
  const create = useAction();
  const rename = useAction();

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button
          onClick={() => {
            setName("");
            setSlug("");
            setSlugTouched(false);
            create.setMsg(null);
            setCreating(true);
          }}
        >
          New agency
        </Button>
      </div>

      {orgs.length === 0 ? (
        <EmptyState title="No agencies yet" action={<Button onClick={() => setCreating(true)}>New agency</Button>}>
          An agency is a separate workspace with its own people, roles, clients, projects and tasks. Create the first one with New agency.
        </EmptyState>
      ) : (
        <TableWrap>
          <table className="w-full min-w-[640px] text-[13.5px]">
            <thead>
              <tr>
                <Th>Agency</Th>
                <Th help="A unique short name for the agency, used internally. It cannot be changed later.">Short name</Th>
                <Th help="People who hold at least one role in this agency. Someone with two roles is counted once.">People</Th>
                <Th help="Projects in this agency, including archived ones.">Projects</Th>
                <Th>Created</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} className="hover:bg-bg [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                  <td className="px-3 py-2.5 font-semibold">{o.name}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone="sand">{o.slug}</Badge>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{o.members}</td>
                  <td className="px-3 py-2.5 tabular-nums">{o.projects}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-muted">{o.created}</td>
                  <td className="px-3 py-2.5 text-right">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => {
                        rename.setMsg(null);
                        setEditName(o.name);
                        setEditing(o);
                      }}
                    >
                      Rename
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}

      <Modal open={creating} onOpenChange={setCreating} title="New agency" description="Creates an empty workspace with the default roles (Admin, Account Manager, Employee) and the default channels.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.go(() => createOrganization({ name, slug }), () => {
              setCreating(false);
            });
          }}
        >
          <Field label="Agency name" required help="The name people see in the sidebar and when choosing which role to sign in as.">
            <input
              className="field"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              required
              maxLength={120}
              autoFocus
            />
          </Field>
          <Field label="Short name" required help="A unique identifier for this agency. Lower-case letters, numbers and hyphens only. It cannot be changed later." hint="For example: bright-ideas">
            <input
              className="field"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              required
              maxLength={40}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <p className="text-[12.5px] text-muted">A person needs a role in an agency to enter it, so you are added as the new agency&apos;s first Admin. Switch to that role from the top bar, then invite everyone else from its Employees screen.</p>
          <Notice msg={create.msg} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.pending}>
              {create.pending ? "Creating…" : "Create agency"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title="Rename agency">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing) return;
            const id = editing.id;
            rename.go(() => renameOrganization(id, editName), () => {
              setEditing(null);
            });
          }}
        >
          <Field label="Agency name" required help="Only the displayed name changes. The agency's data and short name stay the same.">
            <input className="field" value={editName} onChange={(e) => setEditName(e.target.value)} required maxLength={120} autoFocus />
          </Field>
          <Notice msg={rename.msg} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={rename.pending}>
              {rename.pending ? "Saving…" : "Save name"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

// ---------- Demo data ----------

export function DemoPanel({ present }: { present: boolean }) {
  const { pending, msg, go } = useAction();
  return (
    <div className="space-y-3">
      {present && (
        <ConfirmButton
          label={pending ? "Removing…" : "Remove demo data"}
          disabled={pending}
          title="Remove all demo data?"
          body={
            <>
              This permanently deletes the sample brands, the sample people (Anjali, Rahul, Arjun, Meera), the sample projects with their sprints, and every sample task with its comments and attachments. Anything you created yourself <b className="text-ink">inside a sample project</b> is deleted with it. Records you created elsewhere are kept. This cannot be undone.
            </>
          }
          confirmLabel="Yes, remove demo data"
          onConfirm={() => go(removeDemo, "Demo data removed.")}
        />
      )}
      <Notice msg={msg} />
    </div>
  );
}

// ---------- Work limits ----------

export function WorkLimitsForm({ maxInProgress, maxPaused }: { maxInProgress: number; maxPaused: number }) {
  const [v, setV] = useState({ maxInProgress: String(maxInProgress), maxPaused: String(maxPaused) });
  const { pending, msg, go } = useAction();
  return (
    <form
      className="max-w-2xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        go(() => saveWorkLimits(v), "Work limits saved. They apply to the next move.");
      }}
    >
      <Card>
        <SectionTitle help="workLimits">Limits per person</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Tasks in progress at once"
            required
            help="The most tasks one person can be working on at the same time. Moving another task into an in-progress column is refused until one is completed or paused."
            hint="Whole number. 1 is recommended. 0 = no limit."
          >
            <input className="field" type="number" min={0} max={50} step={1} required value={v.maxInProgress} onChange={(e) => setV((s) => ({ ...s, maxInProgress: e.target.value }))} />
          </Field>
          <Field
            label="Tasks on pause at once"
            required
            help="The most tasks one person can keep paused. Pausing another is refused until one is completed or moved back to To do."
            hint="Whole number. 0 = no limit."
          >
            <input className="field" type="number" min={0} max={50} step={1} required value={v.maxPaused} onChange={(e) => setV((s) => ({ ...s, maxPaused: e.target.value }))} />
          </Field>
        </div>
        <p className="mt-4 text-[12.5px] text-muted">
          Every in-progress column counts, including review columns. Campaigns are not limited or timed. A task that has subtasks does not use a slot itself - its subtasks do. Tasks already over a new limit stay
          where they are; only new moves are checked.
        </p>
      </Card>
      <Notice msg={msg} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
