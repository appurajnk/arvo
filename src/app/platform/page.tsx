import Link from "next/link";
import { Card, Metric, PageHeader, SectionTitle, TableWrap, Th } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import type { Legend } from "@/lib/help";
import { emailEnabled } from "@/lib/mailer";
import { requirePlatform } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { storageConfigured } from "@/lib/storage";

const SETUP_STATE: Legend = {
  ok: { label: "Configured", tone: "mint", help: "The required values are saved. Use the test button on its page to confirm they work." },
  missing: { label: "Not set up", tone: "butter", help: "Required values are missing, so this feature is switched off." },
};

const JOBS: { command: string; when: string; what: string }[] = [
  { command: "node scripts/jobs.mjs reminders", when: "Once a day", what: "Sends deadline reminders and overdue alerts, using the timing set under Branding & locale." },
  { command: "node scripts/jobs.mjs snapshots", when: "Once a day", what: "Records the points remaining in each active sprint. Burndown charts are drawn from these daily records." },
  { command: "node scripts/jobs.mjs outbox", when: "Every 5 minutes", what: "Sends the emails waiting in the queue. Without it, no notification emails go out." },
];

export default async function PlatformOverviewPage() {
  await requirePlatform();
  const [google, ai, storageOk, emailOk, agencies, people, projects, tasks, pending, failed] = await Promise.all([
    getSettings("google"),
    getSettings("ai"),
    storageConfigured(),
    emailEnabled(),
    prisma.organization.count(),
    prisma.user.count({ where: { active: true } }),
    prisma.project.count(),
    prisma.task.count(),
    prisma.emailOutbox.count({ where: { status: "PENDING" } }),
    prisma.emailOutbox.count({ where: { status: "FAILED" } }),
  ]);

  const services = [
    { name: "Google sign-in", href: "/platform/auth", ok: Boolean(google.clientId && google.clientSecret), off: "Nobody can sign in until this is set up." },
    { name: "File storage", href: "/platform/storage", ok: storageOk, off: "People cannot attach files to tasks." },
    { name: "Email", href: "/platform/email", ok: emailOk, off: "Notifications appear in the app only; no emails are sent." },
    { name: "AI", href: "/platform/ai", ok: Boolean(ai.apiKey), off: "Optional. No feature uses AI yet." },
  ];

  return (
    <>
      <PageHeader title="Platform overview" help="platform" legends={[{ title: "Setup status", items: SETUP_STATE }]} subtitle="What is set up on this installation, and how much is in it." />

      <SectionTitle help="Each card is one service Arvo connects to. Open a card to enter or change its settings." legends={[{ title: "Setup status", items: SETUP_STATE }]}>
        Services
      </SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {services.map((s) => (
          <Link key={s.href} href={s.href} className="lift block rounded-3xl">
            <Card tone={s.ok ? "mint" : "butter"} className="h-full">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-[15px] font-semibold">{s.name}</span>
                <span className="rounded-full bg-field px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap text-ink">{s.ok ? "Configured" : "Not set up"}</span>
              </div>
              <p className="mt-2 text-[12.5px] opacity-80">{s.ok ? "Settings are saved." : s.off}</p>
              <p className="mt-3 text-[12.5px] font-semibold underline underline-offset-2">{s.ok ? "Review settings" : "Set up now"}</p>
            </Card>
          </Link>
        ))}
      </div>

      <SectionTitle className="mt-8" help="Totals across every agency on this installation, demo data included.">
        In this installation
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Agencies" value={agencies} tone="lilac" help="organizations" />
        <Metric label="People" value={people} tone="sky" note="Active accounts" help="employees" />
        <Metric label="Projects" value={projects} tone="peach" help="projects" />
        <Metric label="Tasks" value={tasks} tone="sand" help="tasks" />
      </div>

      <SectionTitle
        className="mt-8"
        help="Notification emails are queued, then sent by the 'outbox' scheduled task. Waiting: not sent yet. Failed: gave up after 5 attempts - check the email settings."
      >
        Email queue
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Waiting to send" value={pending} tone={pending > 0 ? "butter" : "sand"} note={pending > 0 ? "Sent on the next outbox run" : "Nothing waiting"} />
        <Metric label="Failed" value={failed} tone={failed > 0 ? "rose" : "sand"} note={failed > 0 ? "Check Email settings" : "No failures"} />
      </div>

      <SectionTitle
        className="mt-8"
        help="Arvo has no built-in timer. Reminders, burndown records and emails only happen when these commands are run on a schedule by your host."
      >
        Scheduled tasks
      </SectionTitle>
      <p className="mb-3 max-w-2xl text-muted">
        In Coolify, open this application, go to <b className="text-ink">Scheduled Tasks</b> and add these three commands. If they are not added, reminders and notification emails are never sent and burndown charts stay empty.
      </p>
      <TableWrap>
        <table className="w-full min-w-[640px] text-[13.5px]">
          <thead>
            <tr>
              <Th help="Paste this exactly into the Command box of a Coolify scheduled task.">Command</Th>
              <Th help="How often the task should run. Daily tasks can run at any quiet hour.">How often</Th>
              <Th>What it does</Th>
            </tr>
          </thead>
          <tbody>
            {JOBS.map((j) => (
              <tr key={j.command} className="[&>td]:px-3 [&>td]:py-2.5 [&>td]:align-top">
                <td>
                  <code className="select-all whitespace-nowrap rounded-lg bg-field px-2 py-1 text-[12.5px]">{j.command}</code>
                </td>
                <td className="whitespace-nowrap font-semibold">{j.when}</td>
                <td className="text-muted">{j.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
