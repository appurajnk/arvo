"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const TABS = [
  ["backlog", "Backlog"],
  ["board", "Board"],
  ["table", "Table"],
  ["reports", "Reports"],
  ["settings", "Settings"],
] as const;

export function ProjectTabs({ projectKey }: { projectKey: string }) {
  const pathname = usePathname();
  const base = `/projects/${projectKey}`;
  return (
    <nav aria-label="Project sections" className="scroll-thin -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {TABS.map(([slug, label]) => {
        const href = `${base}/${slug}`;
        const active = pathname.toLowerCase().startsWith(href.toLowerCase());
        return (
          <Link
            key={slug}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "press inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13.5px] font-semibold whitespace-nowrap transition-colors",
              active ? "bg-ink text-bg" : "bg-surface text-muted hover:bg-line hover:text-ink",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
