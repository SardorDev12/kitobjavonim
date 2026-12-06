import { describe, expect, it } from 'vitest';

import { elapsedSeconds, remainingSeconds, type ReadingSession } from './readingTimer';

const base: ReadingSession = { entryId: 'b', durationSec: 1800, startedAt: 1_000_000, pausedAt: null, pausedMs: 0 };

describe('session clock', () => {
  it('counts wall-clock time', () => {
    expect(elapsedSeconds(base, 1_000_000 + 65_000)).toBe(65);
    expect(remainingSeconds(base, 1_000_000 + 65_000)).toBe(1735);
  });

  it('stops counting while paused', () => {
    const paused = { ...base, pausedAt: 1_000_000 + 60_000 };
    expect(elapsedSeconds(paused, 1_000_000 + 600_000)).toBe(60);
  });

  it('leaves out time spent paused earlier', () => {
    const resumed = { ...base, pausedMs: 120_000 };
    expect(elapsedSeconds(resumed, 1_000_000 + 300_000)).toBe(180);
  });

  it('never goes past the session length', () => {
    expect(elapsedSeconds(base, 1_000_000 + 9_999_000)).toBe(1800);
    expect(remainingSeconds(base, 1_000_000 + 9_999_000)).toBe(0);
  });
});
