import { EmptyState, PageHeader } from "@/components/ui/core";
import { NewWorkButton } from "@/components/shell/client";
import { prisma } from "@/lib/db";
import { CAMPAIGN_STATUS, PROMO_TYPE } from "@/lib/help";
import { can, projectViewWhere } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { CampaignGrid, type CampaignCard } from "./campaign-grid";

export const metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const ctx = await requireMember();
  const scope = projectViewWhere(ctx.actor);
  if (!can(ctx.perms, "campaigns", "view") || !scope) return <EmptyState title="No access">Your current role cannot view campaigns.</EmptyState>;
  const { currency } = await getSettings("locale");

  const rows = await prisma.task.findMany({
    where: { organizationId: ctx.orgId, type: "EPIC", campaign: { isNot: null }, project: scope },
    include: {
      campaign: true,
      client: { select: { name: true } },
      project: { select: { key: true, name: true } },
      assignee: { select: { name: true } },
      epicChildren: { select: { statusCategory: true } },
    },
    orderBy: [{ createdAt: "desc" }],
  });

  const campaigns: CampaignCard[] = rows.map((c) => ({
    id: c.id,
    title: c.title,
    client: c.client?.name ?? null,
    projectKey: c.project?.key ?? "",
    projectName: c.project?.name ?? "",
    owner: c.assignee?.name ?? null,
    promoType: c.campaign!.promoType,
    status: c.campaign!.status,
    budget: Number(c.campaign!.budget),
    startDate: c.campaign!.startDate?.toISOString() ?? null,
    endDate: c.campaign!.endDate?.toISOString() ?? null,
    total: c.epicChildren.length,
    done: c.epicChildren.filter((t) => t.statusCategory === "DONE").length,
  }));

  return (
    <>
      <PageHeader
        title="Campaigns"
        help="campaigns"
        legends={[
          { title: "Card colours (promotion types)", items: PROMO_TYPE },
          { title: "Campaign statuses", items: CAMPAIGN_STATUS },
        ]}
        subtitle="Each campaign sits inside its brand's project and groups the tasks needed to deliver it. Click a campaign to see or edit its details."
      >
        <NewWorkButton label="New campaign" mode="campaign" />
      </PageHeader>
      {campaigns.length ? (
        <CampaignGrid campaigns={campaigns} currency={currency} />
      ) : (
        <EmptyState title="No campaigns yet" action={<NewWorkButton label="New campaign" mode="campaign" />}>
          A campaign is a client promotion with dates, a budget and a type (digital, offline or both). Create a project for the brand first, then add a campaign to it.
        </EmptyState>
      )}
    </>
  );
}
