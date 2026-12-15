import Link from "next/link";
import type { ReactNode } from "react";
import type { PersonaOption, SessionUser } from "@/lib/session";
import { NavLink, PersonaMenu, ThemeToggle } from "./client";

export type NavGroup = { title: string; items: { href: string; label: string; icon: string; badge?: number }[] };

type Props = {
  appName: string;
  logoUrl?: string;
  tagline: string;
  nav: NavGroup[];
  user: SessionUser;
  personas: PersonaOption[];
  activePersonaId: string;
  actions?: ReactNode;
  children: ReactNode;
};

/** Page frame shared by the workspace and the platform panel: sidebar, top bar, content. */
export function Shell({ appName, logoUrl, tagline, nav, user, personas, activePersonaId, actions, children }: Props) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1600px] flex-col lg:flex-row">
      <aside className="shrink-0 px-4 pt-4 lg:sticky lg:top-0 lg:h-dvh lg:w-[232px] lg:overflow-y-auto lg:pb-6 lg:pl-5 lg:pr-2 lg:pt-6">
        <Link href="/" className="mb-1 flex items-center gap-2.5 px-2">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-8 w-8 rounded-xl object-cover" />
          ) : (
            <span className="font-display flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-[17px] font-bold text-accent-ink" aria-hidden>
              {appName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="min-w-0">
            <span className="font-display block truncate text-[18px] font-semibold leading-tight">{appName}</span>
            <span className="block truncate text-[11px] text-faint">{tagline}</span>
          </span>
        </Link>
        <nav aria-label="Main" className="scroll-thin mt-4 flex gap-1 overflow-x-auto pb-2 lg:mt-6 lg:flex-col lg:gap-5 lg:overflow-visible lg:pb-0">
          {nav
            .filter((g) => g.items.length)
            .map((g) => (
              <div key={g.title} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
                <p className="mb-1 hidden px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint lg:block">{g.title}</p>
                {g.items.map((i) => (
                  <NavLink key={i.href} {...i} />
                ))}
              </div>
            ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1 px-4 pb-16 lg:px-8">
        <header className="flex items-center justify-end gap-2 py-4 lg:py-6">
          {actions}
          <ThemeToggle />
          <PersonaMenu user={user} personas={personas} activeId={activePersonaId} />
        </header>
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
