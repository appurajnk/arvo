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
