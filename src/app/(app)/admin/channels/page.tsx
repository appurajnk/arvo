import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { CHANNEL_KIND } from "@/lib/help";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { ChannelsClient } from "./client";

export const metadata = { title: "Channels" };

export default async function ChannelsPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "settings", "manage")) {
    return (
      <>
        <PageHeader title="Channels" help="channels" legends={[{ title: "Channel kind", items: CHANNEL_KIND }]} />
        <EmptyState title="Your role cannot manage channels">
          The {ctx.roleName} role does not include the &quot;Agency settings: Manage&quot; permission. Ask an agency admin to add it, or switch to another role from the top bar.
        </EmptyState>
      </>
    );
  }

  const channels = await prisma.channel.findMany({
    where: { organizationId: ctx.orgId },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    include: { _count: { select: { tasks: true } } },
  });

  return <ChannelsClient channels={channels.map((c) => ({ id: c.id, name: c.name, kind: c.kind, tasks: c._count.tasks }))} />;
}
