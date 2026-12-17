export function fmtDate(d: Date | string | null | undefined, timeZone = "Asia/Kolkata"): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone }).format(new Date(d));
}

export function fmtDateTime(d: Date | string | null | undefined, timeZone = "Asia/Kolkata"): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(d));
}

export function fmtMoney(n: number | string, currency = "INR"): string {
  const v = typeof n === "string" ? Number(n) : n;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", { style: "currency", currency, maximumFractionDigits: 0 }).format(v || 0);
  } catch {
    return `${currency} ${v || 0}`;
  }
}

/** yyyy-mm-dd of a moment in the given time zone. */
export function dayKey(d: Date = new Date(), timeZone = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Value for <input type="date"> from a stored date (stored as UTC midnight). */
export function toDateInput(d: Date | string | null | undefined): string {
  if (!d) return "";
  return new Date(d).toISOString().slice(0, 10);
}

export function parseDateInput(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Overdue when not done and the due day is before today (in the agency time zone). */
export function isOverdue(due: Date | string | null | undefined, statusCategory: string, timeZone = "Asia/Kolkata"): boolean {
  if (!due || statusCategory === "DONE") return false;
  return new Date(due).toISOString().slice(0, 10) < dayKey(new Date(), timeZone);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function taskKey(projectKey: string | null | undefined, number: number | null | undefined): string {
  return projectKey && number ? `${projectKey}-${number}` : "";
}

/**
 * Reads a time amount the way Jira does: "2h 30m", "1d", "1w 2d", or a bare number of hours.
 * A day is 8 working hours and a week is 5 days. Returns minutes, or null when it cannot be read.
 */
export function parseDuration(input: string | null | undefined): number | null {
  const s = (input ?? "").trim().toLowerCase();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) * 60);
  const unit: Record<string, number> = { w: 2400, d: 480, h: 60, m: 1 };
  let total = 0;
  let rest = s;
  while (rest) {
    const m = rest.match(/^(\d+(?:\.\d+)?)\s*([wdhm])\s*/);
    if (!m) return null;
    total += Number(m[1]) * unit[m[2]!]!;
    rest = rest.slice(m[0].length);
  }
  return Math.round(total);
}

export function fmtDuration(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "0m";
  let left = Math.round(minutes);
  const parts: string[] = [];
  for (const [label, size] of [["w", 2400], ["d", 480], ["h", 60], ["m", 1]] as const) {
    const n = Math.floor(left / size);
    if (n) parts.push(`${n}${label}`);
    left -= n * size;
  }
  return parts.join(" ");
}

/** A length of clock time in hours and minutes, for example "26h 10m". */
export function fmtClock(seconds: number | null | undefined): string {
  const s = Math.round(seconds ?? 0);
  if (s <= 0) return "0m";
  if (s < 60) return "<1m";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
