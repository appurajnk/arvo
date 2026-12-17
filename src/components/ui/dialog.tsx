"use client";

import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = { open: boolean; onOpenChange: (v: boolean) => void; title: ReactNode; description?: string; children: ReactNode; wide?: boolean };

/** Centred dialog for short forms. */
export function Modal({ open, onOpenChange, title, description, children, wide }: Props) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="anim-fade fixed inset-0 z-50 bg-black/35" />
        <D.Content
          aria-describedby={undefined}
          className={cn("anim-pop scroll-thin fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[28px] bg-bg p-6", wide ? "max-w-3xl" : "max-w-xl")}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <D.Title className="font-display text-[19px] font-semibold">{title}</D.Title>
              {description && <p className="mt-1 text-muted">{description}</p>}
            </div>
            <D.Close aria-label="Close" className="rounded-full p-2 text-muted hover:bg-surface hover:text-ink">
              <X size={18} />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Right-hand side panel for records with a lot of detail. */
export function SidePanel({ open, onOpenChange, title, children, wide }: Omit<Props, "description">) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="anim-fade fixed inset-0 z-50 bg-black/35" />
        <D.Content aria-describedby={undefined} className={cn("anim-slide scroll-thin fixed inset-y-0 right-0 z-50 w-full overflow-y-auto bg-bg p-5 sm:p-7", wide ? "max-w-[1120px]" : "max-w-[720px]")}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <D.Title asChild>
              <div className="min-w-0 flex-1">{title}</div>
            </D.Title>
            <D.Close aria-label="Close" className="rounded-full p-2 text-muted hover:bg-surface hover:text-ink">
              <X size={18} />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
