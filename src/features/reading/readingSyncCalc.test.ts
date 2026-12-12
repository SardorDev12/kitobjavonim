import { describe, expect, it } from 'vitest';

import {
  aggregateDone,
  chunkMinutes,
  legacyRows,
  newSessionId,
  rowToSession,
  sameSession,
  sessionToRow,
  shouldDropLocalSession,
  uuidFromString,
} from './readingSyncCalc';

const session = { id: newSessionId(), entryId: 'book-1', durationSec: 1800, startedAt: 1_700_000_000_000, pausedAt: null, pausedMs: 5000 };

describe('session rows', () => {
  it('round-trips a session through a row', () => {
    const row = sessionToRow(session, 'u1', 'active');
    expect(rowToSession(row)).toEqual(session);
  });

  it('keeps a pause and a shared session', () => {
    const paused = { ...session, pausedAt: session.startedAt + 60_000, coSessionId: 'co-1' };
    expect(rowToSession(sessionToRow(paused, 'u1', 'active'))).toEqual(paused);
  });

  it('compares sessions by what they say', () => {
    expect(sameSession(session, { ...session })).toBe(true);
    expect(sameSession(session, { ...session, pausedAt: 1 })).toBe(false);
    expect(sameSession(null, null)).toBe(true);
    expect(sameSession(session, null)).toBe(false);
  });
});

describe('ids', () => {
  it('makes uuid-shaped ids', () => {
    expect(newSessionId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidFromString('a|b')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('is stable and distinct per text', () => {
    expect(uuidFromString('x')).toBe(uuidFromString('x'));
    expect(uuidFromString('x')).not.toBe(uuidFromString('y'));
  });
});

describe('totals', () => {
  it('adds finished sessions by day and by book', () => {
    const { log, books } = aggregateDone([
      { entry_id: 'a', minutes: 30, day: '2026-12-01' },
      { entry_id: 'b', minutes: 20, day: '2026-12-01' },
      { entry_id: null, minutes: 10, day: '2026-12-02' },
      { entry_id: 'a', minutes: 15, day: null },
      { entry_id: 'a', minutes: null, day: '2026-12-03' },
    ]);
    expect(log).toEqual({ '2026-12-01': 50, '2026-12-02': 10 });
    expect(books).toEqual({ a: 45, b: 20 });
  });

  it('splits large totals into row-sized pieces', () => {
    expect(chunkMinutes(500)).toEqual([240, 240, 20]);
    expect(chunkMinutes(0)).toEqual([]);
  });

  it('turns old device totals into rows that add back up', () => {
    const rows = legacyRows('u1', { '2026-11-01': 300 }, { a: 100 }, (k) => k);
    const { log, books } = aggregateDone(rows);
    expect(log).toEqual({ '2026-11-01': 300 });
    expect(books).toEqual({ a: 100 });
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });
});

describe('letting go of a local session', () => {
  it('drops one that ended on another device', () => {
    expect(shouldDropLocalSession({ logged: false }, true)).toBe(true);
  });
  it('keeps a finished one that is waiting for the page number', () => {
    expect(shouldDropLocalSession({ logged: true }, true)).toBe(false);
  });
});
