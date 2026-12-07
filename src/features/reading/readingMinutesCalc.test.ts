import { describe, expect, it } from 'vitest';

import { addMinutesToLog, dayKey, lastDays, minutesStreak, minutesToday, splitMinutes } from './readingMinutesCalc';

const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12, 0, 0);

describe('dayKey', () => {
  it('uses the local calendar date', () => {
    expect(dayKey(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(dayKey(new Date(2026, 0, 3, 0, 1))).toBe('2026-01-03');
  });
});

describe('addMinutesToLog / minutesToday', () => {
  it('adds up the minutes of a day', () => {
    const now = noon(2026, 12, 5);
    let log = addMinutesToLog({}, 12, now);
    log = addMinutesToLog(log, 18, now);
    expect(minutesToday(log, now)).toBe(30);
  });

  it('ignores zero or negative amounts', () => {
    const now = noon(2026, 12, 5);
    expect(addMinutesToLog({}, 0, now)).toEqual({});
    expect(addMinutesToLog({}, -3, now)).toEqual({});
  });
});

describe('minutesStreak', () => {
  it('counts consecutive days ending today', () => {
    const now = noon(2026, 12, 5);
    const log = { '2026-12-05': 30, '2026-12-04': 10, '2026-12-03': 5, '2026-12-01': 40 };
    expect(minutesStreak(log, now)).toBe(3);
  });

  it('does not break just because today has not happened yet', () => {
    const now = noon(2026, 12, 5);
    expect(minutesStreak({ '2026-12-04': 30, '2026-12-03': 30 }, now)).toBe(2);
  });

  it('is 0 after a skipped day', () => {
    const now = noon(2026, 12, 5);
    expect(minutesStreak({ '2026-12-03': 30 }, now)).toBe(0);
    expect(minutesStreak({}, now)).toBe(0);
  });
});

describe('lastDays', () => {
  it('returns the last N days oldest first with their minutes', () => {
    const now = noon(2026, 12, 5);
    const days = lastDays({ '2026-12-05': 30, '2026-12-03': 12 }, 7, now);
    expect(days).toHaveLength(7);
    expect(dayKey(days[0].date)).toBe('2026-11-29');
    expect(dayKey(days[6].date)).toBe('2026-12-05');
    expect(days[6].minutes).toBe(30);
    expect(days[4].minutes).toBe(12);
    expect(days[5].minutes).toBe(0);
  });
});

describe('splitMinutes', () => {
  it('splits into hours and minutes', () => {
    expect(splitMinutes(200)).toEqual({ hours: 3, minutes: 20 });
    expect(splitMinutes(45.4)).toEqual({ hours: 0, minutes: 45 });
  });
});

describe('minutesInRange / addBookMinutes', () => {
  it('sums every local day in the range, ends included', async () => {
    const { minutesInRange } = await import('./readingMinutesCalc');
    const log = { '2026-03-01': 10, '2026-03-02': 20, '2026-03-03': 30, '2026-03-05': 99 };
    expect(minutesInRange(log, new Date(2026, 2, 1, 15), new Date(2026, 2, 3, 2))).toBe(60);
    expect(minutesInRange(log, new Date(2026, 2, 4), new Date(2026, 2, 4))).toBe(0);
  });
  it('adds minutes per book and ignores zero', async () => {
    const { addBookMinutes } = await import('./readingMinutesCalc');
    expect(addBookMinutes({ a: 5 }, 'a', 30)).toEqual({ a: 35 });
    expect(addBookMinutes({}, 'b', 0)).toEqual({});
  });
});

describe('clampGoal', () => {
  it('keeps the goal between 5 and 600 whole minutes', async () => {
    const { clampGoal } = await import('./readingMinutesCalc');
    expect(clampGoal(0)).toBe(5);
    expect(clampGoal(45.4)).toBe(45);
    expect(clampGoal(9999)).toBe(600);
    expect(clampGoal(NaN)).toBe(30);
  });
});
