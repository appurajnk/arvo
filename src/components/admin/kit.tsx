"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/lib/action";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/core";
import { Modal } from "@/components/ui/dialog";

export type Msg = { ok: boolean; text: string } | null;

/**
 * Runs a server action, keeps a pending flag and a success / error message,
 * and refreshes the page data afterwards.
 */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);

  function go<T>(fn: () => Promise<Result<T>>, done?: string | ((data: T) => Msg | void)) {
    setMsg(null);
    start(async () => {
      let r: Result<T>;
      try {
        r = await fn();
      } catch {
        setMsg({ ok: false, text: "Could not reach the server. Check your connection and try again." });
        return;
      }
      if (!r.ok) {
        setMsg({ ok: false, text: r.error });
        return;
      }
      const m = typeof done === "function" ? done(r.data) : done ? { ok: true, text: done } : null;
      setMsg(m ?? null);
      router.refresh();
    });
  }

  return { pending, msg, setMsg, go };
}

/** Green (worked) or red (failed) message under a form. */
export function Notice({ msg, className }: { msg: Msg; className?: string }) {
  if (!msg) return null;
  return (
    <p role={msg.ok ? "status" : "alert"} className={cn("rounded-2xl px-4 py-2.5 text-[13px] font-medium break-words", msg.ok ? "tone-mint" : "tone-rose", className)}>
      {msg.text}
    </p>
  );
}

/** A button that asks "are you sure?" in a dialog before running. */
export function ConfirmButton({
  label,
  title,
  body,
  confirmLabel,
  onConfirm,
  variant = "danger",
  size,
  disabled,
  ariaLabel,
}: {
  label: ReactNode;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  variant?: "primary" | "soft" | "ghost" | "danger";
  size?: "sm" | "md";
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} disabled={disabled} aria-label={ariaLabel} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={title}>
        <div className="text-muted">{body}</div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="soft" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </Modal>
    </>
  );
}

/** Read-only text with a Copy button, for values that must be pasted elsewhere exactly. */
export function CopyBlock({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-start gap-2">
      <code className="min-w-0 flex-1 select-all whitespace-pre-wrap break-all rounded-xl bg-field px-3 py-2 text-[12.5px] text-ink">{value}</code>
      <Button
        variant="soft"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard blocked - the text can still be selected by hand */
          }
        }}
      >
        {copied ? "Copied" : label}
      </Button>
    </div>
  );
}

/** A ticked / unticked option with its own text, used inside a Field. */
export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn("flex items-start gap-2.5 text-[13.5px]", disabled && "opacity-60")}>
      <input type="checkbox" className="mt-[3px] h-4 w-4 shrink-0 accent-[var(--accent)]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}
