"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { Info } from "lucide-react";
import { useState } from "react";
import { HELP, type HelpKey, type Legend } from "@/lib/help";
import { cn } from "@/lib/cn";

type Props = {
  /** A key from the help catalogue, or literal text. */
  help?: HelpKey | (string & {});
  /** One or more legends shown under the text. */
  legends?: { title: string; items: Legend }[];
  className?: string;
  label?: string;
};

/**
 * The (i) icon. Shows an explanation - and, where colours or badges carry meaning, a legend -
 * on hover, keyboard focus or tap.
 */
export function InfoTip({ help, legends, className, label = "More information" }: Props) {
  const [open, setOpen] = useState(false);
  const text = help ? ((HELP as Record<string, string>)[help] ?? help) : null;
  if (!text && !legends?.length) return null;
  return (
    <Tooltip.Root open={open} onOpenChange={setOpen} delayDuration={120}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((v) => !v);
          }}
          className={cn("inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full align-middle text-faint hover:text-ink", className)}
        >
          <Info size={14} strokeWidth={2.2} aria-hidden />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="anim-pop z-[80] max-w-[320px] rounded-2xl bg-ink px-3.5 py-3 text-[12.5px] font-normal normal-case leading-relaxed tracking-normal text-bg"
        >
          {text && <p>{text}</p>}
          {legends?.map((l) => (
            <div key={l.title} className={cn(text || legends.indexOf(l) > 0 ? "mt-2.5" : "")}>
              <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider opacity-60">{l.title}</p>
              <ul className="space-y-1.5">
                {Object.entries(l.items).map(([key, item]) => (
                  <li key={key} className="flex gap-2">
                    <span className={cn("mt-px h-fit shrink-0 rounded-full px-2 py-px text-[11px] font-semibold", `tone-${item.tone}`)}>{item.label}</span>
                    <span className="opacity-80">{item.help}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <Tooltip.Arrow className="fill-ink" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
