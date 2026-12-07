/** Minutes read per local calendar day, keyed "YYYY-MM-DD". */
export type MinutesLog = Record<string, number>;

export const DAILY_GOAL_MINUTES = 30;
export const MIN_GOAL_MINUTES = 5;
export const MAX_GOAL_MINUTES = 600;

/** Keeps a chosen goal within a sensible range (whole minutes). */
export function clampGoal(minutes: number): number {
  if (!Number.isFinite(minutes)) return DAILY_GOAL_MINUTES;
  return Math.min(MAX_GOAL_MINUTES, Math.max(MIN_GOAL_MINUTES, Math.round(minutes)));
}

/** Local calendar date as "YYYY-MM-DD" (not UTC: a late-evening read belongs to that evening's day). */
export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function shiftDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function addMinutesToLog(log: MinutesLog, minutes: number, now: Date = new Date()): MinutesLog {
  if (!(minutes > 0)) return log;
  const key = dayKey(now);
  return { ...log, [key]: (log[key] ?? 0) + minutes };
}

export function minutesToday(log: MinutesLog, now: Date = new Date()): number {
  return log[dayKey(now)] ?? 0;
}

/**
 * Consecutive days with any reading time, counted back from today. Like the
 * stats page's streak, today not having happened yet does not break it — only
 * a fully skipped day does.
 */
export function minutesStreak(log: MinutesLog, now: Date = new Date()): number {
  let cursor = (log[dayKey(now)] ?? 0) > 0 ? now : shiftDays(now, -1);
  let streak = 0;
  while ((log[dayKey(cursor)] ?? 0) > 0) {
    streak += 1;
    cursor = shiftDays(cursor, -1);
  }
  return streak;
}

/** The last `count` days, oldest first, ending today. */
export function lastDays(log: MinutesLog, count: number, now: Date = new Date()): { date: Date; minutes: number }[] {
  return Array.from({ length: count }, (_, index) => {
    const date = shiftDays(now, index - (count - 1));
    return { date, minutes: log[dayKey(date)] ?? 0 };
  });
}

/** "1 s 20 daq"-style total for a number of minutes, split into whole hours and minutes. */
export function splitMinutes(total: number): { hours: number; minutes: number } {
  const rounded = Math.round(total);
  return { hours: Math.floor(rounded / 60), minutes: rounded % 60 };
}

/** Minutes read on every local day from `start` to `end`, both included. */
export function minutesInRange(log: MinutesLog, start: Date, end: Date): number {
  let total = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cursor <= last) {
    total += log[dayKey(cursor)] ?? 0;
    cursor.setDate(cursor.getDate() + 1);
  }
  return total;
}

/** Minutes read per book (library entry id), on this device. */
export type BookMinutes = Record<string, number>;

export function addBookMinutes(map: BookMinutes, entryId: string, minutes: number): BookMinutes {
  if (!(minutes > 0)) return map;
  return { ...map, [entryId]: (map[entryId] ?? 0) + minutes };
}
