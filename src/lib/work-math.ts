/** Pure helpers for work limits and time tracking (no database access). */

/** Limit message text. Kept pure so the wording can be tested. */
export function limitMessage(kind: "start" | "pause", who: { self: boolean; name: string }, count: number, limit: number, example: string): string {
  const subject = who.self ? "You already have" : `${who.name} already has`;
  const them = who.self ? "you" : "they";
  const tasks = (n: number) => `${n} task${n === 1 ? "" : "s"}`;
  if (kind === "start") {
    return `This task cannot be moved to in progress. ${subject} ${tasks(count)} in progress${example ? ` (${example})` : ""} and the limit is ${limit}. Complete ${count === 1 ? "it" : "one"} or pause ${count === 1 ? "it" : "one"} before ${them} start another.`;
  }
  return `This task cannot be paused. ${subject} ${tasks(count)} on pause${example ? ` (${example})` : ""} and the limit is ${limit}. Complete one, or move one back to To do, before ${them} pause another.`;
}

/** Seconds worked so far, including the stretch that is still running. */
export function trackedSeconds(t: { workSeconds: number; activeSince: Date | string | null }, now = Date.now()): number {
  return t.workSeconds + (t.activeSince ? Math.max(0, Math.round((now - new Date(t.activeSince).getTime()) / 1000)) : 0);
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
