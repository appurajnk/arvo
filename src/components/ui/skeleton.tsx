import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Skeleton building blocks. Each one copies the box sizes, grids and spacing of the real
 * component it stands in for, so a page does not jump when its content arrives.
 * `Sk` is a bar drawn on a card; `card` blocks are the pastel cards themselves.
 */

const bar = "animate-pulse rounded-lg bg-line";
const card = "rounded-3xl bg-surface";

/** A grey bar. Give it a width and height with Tailwind classes. */
export function Sk({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block", bar, className)} />;
}

/** Wraps a page skeleton and tells assistive technology that content is loading. */
export function SkPage({ children, label = "Loading" }: { children: ReactNode; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}

/** Stands in for PageHeader: title, optional subtitle, optional action buttons on the right. */
export function SkHeader({ subtitle = true, actions = 0, titleWidth = "w-52", lines = 1 }: { subtitle?: boolean; actions?: number; titleWidth?: string; /** how many lines the real subtitle wraps to */ lines?: 1 | 2 }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <Sk className={cn("h-8", titleWidth)} />
        {subtitle && <Sk className="mt-2 h-4 w-full max-w-xl" />}
        {subtitle && lines === 2 && <Sk className="mt-[5px] h-4 w-2/5 max-w-xs" />}
      </div>
      {actions > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: actions }, (_, i) => (
            <Sk key={i} className="h-10 w-28 !rounded-full" />
          ))}
        </div>
      )}
    </div>
  );
}

/** Stands in for SectionTitle. */
export function SkTitle({ className, width = "w-40" }: { className?: string; width?: string }) {
  return <Sk className={cn("mb-3 h-[22px]", width, className)} />;
}

/** Stands in for a row of Metric cards. Pass the same grid classes the page uses. */
export function SkMetrics({ count, className, note = true }: { count: number; className: string; note?: boolean }) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn(card, "p-5")}>
          <Sk className="h-[18px] w-24" />
          <Sk className="mt-2 h-[34px] w-14" />
          {note && <Sk className="mt-2 h-[18px] w-28" />}
        </div>
      ))}
    </div>
  );
}

/** Stands in for a row of filter controls: an optional search box, then dropdowns, then a count. */
export function SkFilters({ search = false, selects = 4, className = "mb-3" }: { search?: boolean; selects?: number; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {search && <Sk className="h-[42px] min-w-[200px] flex-1 !rounded-2xl sm:max-w-xs" />}
      {Array.from({ length: selects }, (_, i) => (
        <Sk key={i} className="h-[38px] w-32 !rounded-2xl" />
      ))}
      <Sk className="ml-auto h-4 w-16" />
    </div>
  );
}

/** Stands in for TableWrap + table: a header row and body rows. `first` makes the first column wide, as task tables are. */
export function SkTable({ cols, rows = 8, first = true }: { cols: number; rows?: number; first?: boolean }) {
  const widths = ["w-24", "w-20", "w-16", "w-24", "w-14", "w-20", "w-16", "w-24", "w-12", "w-20"];
  return (
    <div className={cn(card, "overflow-hidden p-2")}>
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            {Array.from({ length: cols }, (_, c) => (
              <th key={c} className="px-3 py-2 text-left">
                <Sk className="h-[14px] w-16" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c} className="px-3 py-2.5">
                  {first && c === 0 ? (
                    <span className="flex min-w-[220px] items-center gap-2.5">
                      <Sk className="h-[18px] w-[18px] shrink-0 !rounded-md" />
                      <Sk className={cn("h-[18px]", r % 3 === 0 ? "w-56" : r % 3 === 1 ? "w-40" : "w-48")} />
                    </span>
                  ) : (
                    <Sk className={cn("h-[18px]", widths[(c + r) % widths.length])} />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Stands in for a task card on a board. */
export function SkTaskCard() {
  return (
    <div className="animate-pulse rounded-2xl bg-line p-3.5">
      <div className="flex items-start gap-2">
        <span className="h-[18px] w-[18px] shrink-0 rounded-md bg-surface" />
        <span className="h-[18px] flex-1 rounded-lg bg-surface" />
      </div>
      <span className="mt-2.5 block h-[21px] w-20 rounded-full bg-surface" />
      <div className="mt-2.5 flex items-center gap-3">
        <span className="h-[14px] w-12 rounded-lg bg-surface" />
        <span className="h-[14px] w-16 rounded-lg bg-surface" />
        <span className="ml-auto h-[22px] w-[22px] rounded-full bg-surface" />
      </div>
    </div>
  );
}

/** Stands in for KanbanBoard: fixed-width columns with a header and cards. */
export function SkBoard({ columns = 3, cards = [3, 2, 3, 1] }: { columns?: number; cards?: number[] }) {
  return (
    <div className="flex gap-3 overflow-hidden pb-3">
      {Array.from({ length: columns }, (_, c) => (
        <div key={c} className={cn(card, "flex w-[290px] shrink-0 flex-col p-2.5")}>
          <div className="flex items-center gap-2 px-2 pb-2.5 pt-1.5">
            <Sk className="h-2 w-2 !rounded-full" />
            <Sk className="h-[18px] w-24" />
            <Sk className="h-[14px] w-4" />
          </div>
          <div className="flex min-h-[80px] flex-col gap-2">
            {Array.from({ length: cards[c % cards.length]! }, (_, i) => (
              <SkTaskCard key={i} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Stands in for a grid of pastel cards (clients, campaigns, projects). */
export function SkCards({ count = 6, className = "grid gap-3 md:grid-cols-2 xl:grid-cols-3", stats = 3, padding = "p-5" }: { count?: number; className?: string; stats?: number; padding?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn(card, padding)}>
          <Sk className="h-[14px] w-16" />
          <Sk className="mt-1.5 h-[23px] w-3/4" />
          <Sk className="mt-2 h-4 w-1/2" />
          <div className={cn("mt-4 grid gap-3", stats === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {Array.from({ length: stats === 3 ? 3 : 4 }, (_, s) => (
              <div key={s}>
                <Sk className="h-[14px] w-14" />
                <Sk className="mt-1.5 h-[18px] w-10" />
              </div>
            ))}
          </div>
          <Sk className="mt-4 h-2.5 w-full !rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Stands in for a list of rounded rows (notifications, approvals). */
export function SkRows({ count = 6, buttons = 0, twoLine = true }: { count?: number; buttons?: number; twoLine?: boolean }) {
  return (
    <ul className="space-y-2">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={cn(card, "flex items-start gap-3 px-4 py-3.5")}>
          <Sk className="mt-1.5 h-2 w-2 shrink-0 !rounded-full" />
          <span className="min-w-0 flex-1">
            <Sk className={cn("h-[20px]", i % 2 ? "w-2/5" : "w-3/5")} />
            {twoLine && <Sk className="mt-1.5 h-[16px] w-4/5" />}
          </span>
          {buttons > 0 ? (
            <span className="flex items-center gap-2">
              {Array.from({ length: buttons }, (_, b) => (
                <Sk key={b} className="h-8 w-20 !rounded-full" />
              ))}
            </span>
          ) : (
            <Sk className="h-[14px] w-20 shrink-0" />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Stands in for a Card holding a section title and form fields in a grid. */
export function SkForm({ fields = 4, cols = 2, title = true, className, lines = 0 }: { fields?: number; cols?: 1 | 2; title?: boolean; className?: string; lines?: number }) {
  return (
    <div className={cn(card, "p-5", className)}>
      {title && <SkTitle />}
      {Array.from({ length: lines }, (_, i) => (
        <Sk key={i} className={cn("mb-2 h-4", i % 2 ? "w-3/5" : "w-11/12")} />
      ))}
      {fields > 0 && (
        <div className={cn("grid gap-4", cols === 2 && "sm:grid-cols-2")}>
          {Array.from({ length: fields }, (_, i) => (
            <div key={i}>
              <Sk className="mb-1.5 h-[18px] w-28" />
              <Sk className="h-[42px] w-full !rounded-2xl" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Stands in for a Card of labelled horizontal bars (reports, workload). */
export function SkBars({ rows = 4, title = true }: { rows?: number; title?: boolean }) {
  return (
    <section>
      {title && <SkTitle />}
      <div className={cn(card, "p-5")}>
        <ul className="space-y-3">
          {Array.from({ length: rows }, (_, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-3">
              <Sk className="h-[20px] w-24" />
              <Sk className="h-2.5 w-full !rounded-full" />
              <Sk className="h-[16px] w-16" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Stands in for a button. */
export function SkButton({ className = "w-24" }: { className?: string }) {
  return <Sk className={cn("h-10 !rounded-full", className)} />;
}
