import { Card, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { requirePlatform } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { OrgsPanel } from "../forms";

export const metadata = { title: "Agencies" };

export default async function PlatformOrganizationsPage() {
  await requirePlatform();
  const [orgs, people, locale] = await Promise.all([
    prisma.organization.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { projects: true } } } }),
    prisma.membership.findMany({ distinct: ["organizationId", "userId"], select: { organizationId: true } }),
    getSettings("locale"),
  ]);
  const members = new Map<string, number>();
  for (const p of people) members.set(p.organizationId, (members.get(p.organizationId) ?? 0) + 1);

  return (
    <>
      <PageHeader title="Agencies" help="organizations" subtitle="Each agency is a separate workspace on this installation." />
      <Card tone="sky" className="mb-5 max-w-3xl">
        <p className="font-display text-[15px] font-semibold">How agencies work</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px]">
          <li>Data is isolated per agency: clients, campaigns, projects, tasks, roles and channels belong to one agency and are never visible from another.</li>
          <li>A person needs a role in an agency to enter it. People are invited, and given roles, from that agency&apos;s Employees screen.</li>
          <li>One person can hold roles in several agencies with the same Google account. They choose which role to act as after signing in.</li>
          <li>Settings in this platform panel (sign-in, storage, email, branding) are shared by all agencies.</li>
        </ul>
      </Card>
      <OrgsPanel
        orgs={orgs.map((o) => ({ id: o.id, name: o.name, slug: o.slug, members: members.get(o.id) ?? 0, projects: o._count.projects, created: fmtDate(o.createdAt, locale.timezone) }))}
      />
    </>
  );
}
