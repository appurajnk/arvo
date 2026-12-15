/** Pure helpers for ranking and sprint charts. */

/** A rank that sorts between two neighbours. Either side may be missing. */
export function rankBetween(prev: number | null | undefined, next: number | null | undefined): number {
  if (prev == null && next == null) return Date.now();
  if (prev == null) return next! - 1000;
  if (next == null) return prev + 1000;
  return (prev + next) / 2;
}

export type BurndownPoint = { day: string; ideal: number; remaining: number | null };

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * One point per day from start to end. `ideal` falls in a straight line from the committed total to zero.
 * `remaining` comes from daily snapshots; days without one carry the last known value, future days are null.
 */
export function burndownSeries(
  startDay: string,
  endDay: string,
  total: number,
  snapshots: { day: string; remainingPoints: number }[],
  today: string,
): BurndownPoint[] {
  if (endDay < startDay) return [];
  const byDay = new Map(snapshots.map((s) => [s.day, s.remainingPoints]));
  const days: string[] = [];
  for (let d = startDay; d <= endDay && days.length < 120; d = addDays(d, 1)) days.push(d);
  const steps = Math.max(1, days.length - 1);
  let last: number = total;
  return days.map((day, i) => {
    const ideal = Math.round((total - (total * i) / steps) * 100) / 100;
    if (day > today) return { day, ideal, remaining: null };
    if (byDay.has(day)) last = byDay.get(day)!;
    return { day, ideal, remaining: last };
  });
}

export function sumPoints(tasks: { storyPoints: number | null }[]): number {
  return tasks.reduce((n, t) => n + (t.storyPoints ?? 0), 0);
}

export function averageVelocity(completed: number[]): number {
  if (!completed.length) return 0;
  return Math.round((completed.reduce((a, b) => a + b, 0) / completed.length) * 10) / 10;
}
