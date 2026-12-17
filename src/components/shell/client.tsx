"use client";

import {
  BarChart3,
  Bell,
  BellRing,
  SlidersHorizontal,
  Timer,
  Building2,
  Check,
  ChevronsUpDown,
  CircleCheckBig,
  Cloud,
  FileClock,
  FolderKanban,
  Gauge,
  KeyRound,
  Kanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Mail,
  Megaphone,
  Moon,
  Palette,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Tags,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { choosePersona, signOutAction } from "@/app/actions/session";
import type { PersonaOption, SessionUser } from "@/lib/session";
import { cn } from "@/lib/cn";
import { Avatar, buttonClass } from "@/components/ui/core";
import { InfoTip } from "@/components/ui/info-tip";
import { useApp } from "@/components/task/provider";

const ICONS = {
  dashboard: LayoutDashboard,
  mywork: UserRound,
  tasks: ListChecks,
  board: Kanban,
  approvals: CircleCheckBig,
  clients: Building2,
  campaigns: Megaphone,
  projects: FolderKanban,
  reports: BarChart3,
  notifications: Bell,
  employees: Users,
  roles: ShieldCheck,
  channels: Tags,
  overview: Gauge,
  google: KeyRound,
  storage: Cloud,
  email: Mail,
  ai: Sparkles,
  branding: Palette,
  orgs: Building2,
  audit: FileClock,
  demo: Trash2,
  limits: SlidersHorizontal,
  time: Timer,
  push: BellRing,
} as const;

export function NavLink({ href, label, icon, badge }: { href: string; label: string; icon: string; badge?: number }) {
  const pathname = usePathname();
  const active = pathname === href || (href !== "/platform" && pathname.startsWith(`${href}/`));
  const Icon = ICONS[icon as keyof typeof ICONS] ?? LayoutDashboard;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2.5 rounded-full px-3 py-2 text-[13.5px] font-medium whitespace-nowrap transition-colors",
        active ? "bg-ink text-bg" : "text-muted hover:bg-surface hover:text-ink",
      )}
    >
      <Icon size={16} strokeWidth={2.1} aria-hidden />
      {label}
      {badge ? <span className="tone-rose ml-auto rounded-full px-1.5 text-[11px] font-bold tabular-nums">{badge > 99 ? "99+" : badge}</span> : null}
    </Link>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  return (
    <button
      type="button"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("arvo-theme", next);
        } catch {}
        setDark(!dark);
      }}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}

/** Shows who is signed in and as which persona, with a switcher and sign out. */
export function PersonaMenu({ user, personas, activeId }: { user: SessionUser; personas: PersonaOption[]; activeId: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = personas.find((p) => p.id === activeId);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex h-10 items-center gap-2 rounded-full bg-surface pl-1.5 pr-3 hover:bg-line">
        <Avatar name={user.name} size={28} />
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-[140px] truncate text-[12.5px] font-semibold">{user.name}</span>
          <span className="block max-w-[140px] truncate text-[11px] text-faint">{active?.label ?? "No persona"}</span>
        </span>
        <ChevronsUpDown size={14} className="text-faint" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="anim-pop absolute right-0 top-12 z-40 w-[280px] origin-top-right rounded-3xl bg-surface p-2">
          <div className="px-3 pb-2 pt-2">
            <p className="truncate text-[13px] font-semibold">{user.name}</p>
            <p className="truncate text-[12px] text-faint">{user.email}</p>
          </div>
          <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">
            Acting as <InfoTip help="persona" />
          </p>
          {personas.map((p) => (
            <form key={p.id} action={choosePersona.bind(null, p.id)}>
              <button type="submit" role="menuitemradio" aria-checked={p.id === activeId} className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left hover:bg-line">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{p.label}</span>
                  <span className="block truncate text-[11.5px] text-faint">{p.sublabel}</span>
                </span>
                {p.id === activeId && <Check size={15} aria-hidden />}
              </button>
            </form>
          ))}
          <form action={signOutAction} className="mt-1 border-t border-line pt-1">
            <button type="submit" role="menuitem" className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-[13px] font-medium text-muted hover:bg-line hover:text-ink">
              <LogOut size={15} aria-hidden /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/** "New task" button for the top bar; hidden when the role cannot create tasks. */
export function NewTaskButton() {
  const { newTask, canCreateTask } = useApp();
  if (!canCreateTask) return null;
  return (
    <button type="button" className={buttonClass("primary")} onClick={() => newTask()}>
      <Plus size={16} aria-hidden /> New task
    </button>
  );
}

/** Opens the new-task dialog with preset values. Renders nothing when the role cannot create. */
export function NewWorkButton({
  label,
  mode = "task",
  projectId,
  epicId,
  sprintId,
  clientId,
  variant = "primary",
  size = "md",
}: {
  label: string;
  mode?: "task" | "campaign" | "epic";
  projectId?: string;
  epicId?: string;
  sprintId?: string;
  clientId?: string;
  variant?: "primary" | "soft" | "ghost";
  size?: "sm" | "md";
}) {
  const { newTask, canCreateTask, canCreateCampaign } = useApp();
  if (mode === "task" ? !canCreateTask : !canCreateCampaign) return null;
  return (
    <button type="button" className={buttonClass(variant, size)} onClick={() => newTask({ mode, projectId, epicId, sprintId, clientId })}>
      <Plus size={size === "sm" ? 14 : 16} aria-hidden /> {label}
    </button>
  );
}
