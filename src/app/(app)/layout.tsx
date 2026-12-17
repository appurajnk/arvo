import { Suspense } from "react";
import { Shell, type NavGroup } from "@/components/shell/shell";
import { NewTaskButton } from "@/components/shell/client";
import { AppProvider } from "@/components/task/provider";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireMember();
  const [branding, locale, unread] = await Promise.all([
    getSettings("branding"),
    getSettings("locale"),
    prisma.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
  ]);
  const p = ctx.perms;
  const item = (show: boolean, href: string, label: string, icon: string, badge?: number) => (show ? [{ href, label, icon, badge }] : []);

  const nav: NavGroup[] = [
    {
      title: "Work",
      items: [
        ...item(true, "/dashboard", "Dashboard", "dashboard"),
        ...item(can(p, "tasks", "view"), "/my-work", "My work", "mywork"),
        ...item(can(p, "tasks", "view"), "/tasks", "All tasks", "tasks"),
        ...item(can(p, "tasks", "view"), "/board", "All work board", "board"),
        ...item(can(p, "approvals", "view"), "/approvals", "Approvals", "approvals"),
      ],
    },
    {
      title: "Clients",
      items: [
        ...item(can(p, "clients", "view"), "/clients", "Client brands", "clients"),
        ...item(can(p, "campaigns", "view"), "/campaigns", "Campaigns", "campaigns"),
        ...item(can(p, "projects", "view"), "/projects", "Projects", "projects"),
      ],
    },
    {
      title: "Insight",
      items: [...item(can(p, "reports", "view"), "/reports", "Reports", "reports"), ...item(can(p, "reports", "view") && can(p, "tasks", "view"), "/time", "Time analytics", "time"), ...item(true, "/notifications", "Notifications", "notifications", unread)],
    },
    {
      title: "Agency",
      items: [
        ...item(can(p, "employees", "view"), "/admin/employees", "Employees", "employees"),
        ...item(can(p, "roles", "manage"), "/admin/roles", "Roles & permissions", "roles"),
        ...item(can(p, "settings", "manage"), "/admin/channels", "Channels", "channels"),
        ...item(can(p, "settings", "manage"), "/admin/push", "Phone notifications", "push"),
      ],
    },
  ];

  return (
    <Suspense>
      <AppProvider
        info={{
          timezone: locale.timezone,
          currency: locale.currency,
          userId: ctx.user.id,
          canCreateTask: can(p, "tasks", "create"),
          canCreateCampaign: can(p, "campaigns", "create"),
        }}
      >
        <Shell
          appName={branding.appName || "Arvo"}
          logoUrl={branding.logoUrl}
          tagline={branding.agencyName || ctx.orgName}
          nav={nav}
          user={ctx.user}
          personas={ctx.personas}
          activePersonaId={ctx.personaId}
          actions={<NewTaskButton />}
        >
          {children}
        </Shell>
      </AppProvider>
    </Suspense>
  );
}
