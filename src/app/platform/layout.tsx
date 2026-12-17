import { Shell, type NavGroup } from "@/components/shell/shell";
import { requirePlatform } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Platform admin" };

const nav: NavGroup[] = [
  { title: "Platform", items: [{ href: "/platform", label: "Overview", icon: "overview" }] },
  {
    title: "Configuration",
    items: [
      { href: "/platform/auth", label: "Google sign-in", icon: "google" },
      { href: "/platform/storage", label: "File storage", icon: "storage" },
      { href: "/platform/email", label: "Email", icon: "email" },
      { href: "/platform/ai", label: "AI", icon: "ai" },
      { href: "/platform/branding", label: "Branding & locale", icon: "branding" },
      { href: "/platform/work", label: "Work limits", icon: "limits" },
    ],
  },
  {
    title: "Manage",
    items: [
      { href: "/platform/organizations", label: "Agencies", icon: "orgs" },
      { href: "/platform/audit", label: "Audit log", icon: "audit" },
      { href: "/platform/demo", label: "Demo data", icon: "demo" },
    ],
  },
];

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const s = await requirePlatform();
  const branding = await getSettings("branding");
  return (
    <Shell appName={branding.appName || "Arvo"} logoUrl={branding.logoUrl} tagline="Platform admin" nav={nav} user={s.user} personas={s.personas} activePersonaId="platform">
      {children}
    </Shell>
  );
}
