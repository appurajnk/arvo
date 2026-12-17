import { EmptyState, PageHeader } from "@/components/ui/core";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { PUSH_KINDS } from "@/lib/push";
import { requireMember } from "@/lib/session";
import { getMaskedSettings } from "@/lib/settings";
import { PushSettingsForm } from "./client";

export const metadata = { title: "Phone notifications" };

export default async function PushSettingsPage() {
  const ctx = await requireMember();
  if (!can(ctx.perms, "settings", "manage")) {
    return (
      <>
        <PageHeader title="Phone notifications" help="pushAdmin" />
        <EmptyState title="Your role cannot manage phone notifications">
          The {ctx.roleName} role does not include the &quot;Agency settings: Manage&quot; permission. You can still connect your own phone from the Notifications page.
        </EmptyState>
      </>
    );
  }
  const [{ values, has }, people] = await Promise.all([
    getMaskedSettings("push", ctx.orgId),
    prisma.user.findMany({
      where: { active: true, memberships: { some: { organizationId: ctx.orgId } } },
      select: { id: true, name: true, email: true, ntfyTopic: true, pushEnabled: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Phone notifications"
        help="pushAdmin"
        subtitle="Send Arvo's alerts to people's phones through the free ntfy app (iPhone and Android). Switch it on here; each person then connects their own phone from their Notifications page."
      />
      <PushSettingsForm
        values={values}
        hasToken={Boolean(has.accessToken)}
        kinds={PUSH_KINDS}
        people={people.map((p) => ({ id: p.id, name: p.name, email: p.email, state: !p.ntfyTopic ? "none" : p.pushEnabled ? "on" : "off" }))}
      />
    </>
  );
}
