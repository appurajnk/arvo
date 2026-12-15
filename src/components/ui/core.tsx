import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { HelpKey, Legend, Tone } from "@/lib/help";
import { initials } from "@/lib/format";
import { InfoTip } from "./info-tip";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "soft" | "ghost" | "danger";
  size?: "sm" | "md";
};

export function buttonClass(variant: ButtonProps["variant"] = "primary", size: ButtonProps["size"] = "md", className?: string) {
  return cn(
    "press inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-[background,opacity,transform] duration-150 disabled:opacity-50",
    size === "sm" ? "h-8 px-3 text-[12.5px]" : "h-10 px-4 text-[13.5px]",
    variant === "primary" && "bg-ink text-bg hover:opacity-90",
    variant === "soft" && "bg-surface text-ink hover:bg-line",
    variant === "ghost" && "text-muted hover:bg-surface hover:text-ink",
    variant === "danger" && "tone-rose hover:opacity-85",
    className,
  );
}

export function Button({ variant, size, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

/** Pastel-filled card: no border, no shadow, rounded. */
export function Card({ tone = "surface", className, children }: { tone?: Tone | "surface"; className?: string; children: ReactNode }) {
  return <div className={cn("rounded-3xl p-5", `tone-${tone}`, className)}>{children}</div>;
}

export function Badge({ tone = "sand", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap", `tone-${tone}`, className)}>{children}</span>;
}

export function Avatar({ name, size = 24 }: { name: string | null | undefined; size?: number }) {
  if (!name) {
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-line text-faint" style={{ width: size, height: size, fontSize: size * 0.42 }} title="Unassigned">
        ?
      </span>
    );
  }
  const tones: Tone[] = ["sky", "mint", "peach", "lilac", "butter", "rose"];
  const tone = tones[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % tones.length]!;
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold", `tone-${tone}`)} style={{ width: size, height: size, fontSize: size * 0.4 }} title={name}>
      {initials(name)}
    </span>
  );
}

type TipProps = { help?: HelpKey | (string & {}); legends?: { title: string; items: Legend }[] };

export function PageHeader({ title, help, legends, subtitle, children }: TipProps & { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-[26px] font-semibold leading-tight">
          <span className="text-balance">{title}</span>
          <InfoTip help={help} legends={legends} label={`About ${title}`} />
        </h1>
        {subtitle && <p className="mt-1 max-w-2xl text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function SectionTitle({ children, help, legends, className }: TipProps & { children: ReactNode; className?: string }) {
  return (
    <h2 className={cn("mb-3 flex items-center gap-1.5 text-[15px] font-semibold", className)}>
      {children}
      <InfoTip help={help} legends={legends} />
    </h2>
  );
}

/** Label + (i) + control + optional helper text. */
export function Field({ label, help, legends, hint, children, className, required }: TipProps & { label: string; hint?: ReactNode; children: ReactNode; className?: string; required?: boolean }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
        <span>
          {label}
          {required && <span className="text-[var(--rose-ink)]"> *</span>}
        </span>
        <InfoTip help={help} legends={legends} label={`About ${label}`} />
      </div>
      {children}
      {hint && <p className="mt-1 text-[12px] text-faint">{hint}</p>}
    </div>
  );
}

export function Metric({ label, value, note, tone, help }: { label: string; value: ReactNode; note?: string; tone: Tone; help?: HelpKey | (string & {}) }) {
  return (
    <Card tone={tone} className="lift">
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold opacity-80">
        {label}
        <InfoTip help={help} className="!text-current opacity-60 hover:opacity-100" />
      </div>
      <div className="font-display mt-2 text-[34px] font-semibold leading-none tabular-nums">{value}</div>
      {note && <div className="mt-2 text-[12px] opacity-75">{note}</div>}
    </Card>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-3xl bg-surface px-6 py-10 text-center">
      <p className="font-display text-[16px] font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1.5 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Bar({ value, max, tone = "sky" }: { value: number; max: number; tone?: Tone }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-line" role="img" aria-label={`${value} of ${max}`}>
      <div className={cn("h-full rounded-full", `dot-${tone}`)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Column header with optional (i). Use inside <thead>. */
export function Th({ children, help, legends, className }: TipProps & { children?: ReactNode; className?: string }) {
  return (
    <th className={cn("px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-faint whitespace-nowrap", className)}>
      <span className="inline-flex items-center gap-1">
        {children}
        <InfoTip help={help} legends={legends} />
      </span>
    </th>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="scroll-thin overflow-x-auto rounded-3xl bg-surface p-2">{children}</div>;
}
