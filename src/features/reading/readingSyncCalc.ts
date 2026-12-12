import type { ReadingSession } from './readingTimer';
import { type BookMinutes } from './readingMinutesCalc';
import type { MinutesLog } from './readingMinutesCalc';

/** A row of the reading_sessions table (see 0046_reading_sync.sql). */
export type SessionRow = {
  id: string;
  user_id: string;
  entry_id: string | null;
  started_at: string;
  duration_sec: number;
  paused_at: string | null;
  paused_ms: number;
  co_session_id: string | null;
  status: 'active' | 'done' | 'cancelled';
  minutes: number | null;
  day: string | null;
  updated_at?: string;
};

export const MAX_ROW_MINUTES = 240;

/** A random v4-style id (React Native has no crypto.randomUUID everywhere). */
export function newSessionId(random: () => number = Math.random): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function sessionToRow(
  session: ReadingSession & { id: string },
  userId: string,
  status: SessionRow['status'],
  extra: { minutes?: number; day?: string } = {}
): SessionRow {
  return {
    id: session.id,
    user_id: userId,
    entry_id: session.entryId,
    started_at: new Date(session.startedAt).toISOString(),
    duration_sec: Math.min(14400, Math.max(1, Math.round(session.durationSec))),
    paused_at: session.pausedAt === null ? null : new Date(session.pausedAt).toISOString(),
    paused_ms: Math.max(0, Math.round(session.pausedMs)),
    co_session_id: session.coSessionId ?? null,
    status,
    minutes: extra.minutes ?? null,
    day: extra.day ?? null,
  };
}

export function rowToSession(row: SessionRow): ReadingSession & { id: string } {
  return {
    id: row.id,
    entryId: row.entry_id ?? '',
    durationSec: row.duration_sec,
    startedAt: Date.parse(row.started_at),
    pausedAt: row.paused_at ? Date.parse(row.paused_at) : null,
    pausedMs: Number(row.paused_ms),
    ...(row.co_session_id ? { coSessionId: row.co_session_id } : {}),
  };
}

/** Whether a local session already says the same as the server's row (so applying it would change nothing). */
export function sameSession(a: ReadingSession | null, b: ReadingSession | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.entryId === b.entryId &&
    a.durationSec === b.durationSec &&
    a.startedAt === b.startedAt &&
    a.pausedAt === b.pausedAt &&
    a.pausedMs === b.pausedMs &&
    (a.coSessionId ?? null) === (b.coSessionId ?? null)
  );
}

/** Day-by-day and book-by-book totals from the person's finished sessions. */
export function aggregateDone(rows: Pick<SessionRow, 'entry_id' | 'minutes' | 'day'>[]): {
  log: MinutesLog;
  books: BookMinutes;
} {
  const log: MinutesLog = {};
  const books: BookMinutes = {};
  for (const row of rows) {
    const minutes = row.minutes ?? 0;
    if (!(minutes > 0)) continue;
    if (row.day) log[row.day] = (log[row.day] ?? 0) + minutes;
    if (row.entry_id) books[row.entry_id] = (books[row.entry_id] ?? 0) + minutes;
  }
  return { log, books };
}

/** A total split into row-sized pieces (a row holds at most 240 minutes). */
export function chunkMinutes(total: number): number[] {
  const parts: number[] = [];
  let left = Math.max(0, Math.round(total));
  while (left > 0) {
    const part = Math.min(MAX_ROW_MINUTES, left);
    parts.push(part);
    left -= part;
  }
  return parts;
}

/**
 * Rows that carry minutes read before syncing existed: one per day with
 * minutes (no book) and one per book (no day) — the same split the device
 * kept them in, so nothing is counted twice. The id is made from the owner,
 * the key and the piece number, so uploading twice writes the same rows.
 */
export function legacyRows(
  userId: string,
  log: MinutesLog,
  books: BookMinutes,
  idFor: (key: string) => string
): SessionRow[] {
  const rows: SessionRow[] = [];
  const base = { user_id: userId, duration_sec: 60, paused_at: null, paused_ms: 0, co_session_id: null, status: 'done' as const };
  for (const [day, total] of Object.entries(log)) {
    chunkMinutes(total).forEach((minutes, index) => {
      rows.push({ ...base, id: idFor(`day:${day}:${index}`), entry_id: null, started_at: `${day}T12:00:00.000Z`, minutes, day });
    });
  }
  for (const [entry, total] of Object.entries(books)) {
    chunkMinutes(total).forEach((minutes, index) => {
      rows.push({ ...base, id: idFor(`book:${entry}:${index}`), entry_id: entry, started_at: new Date(0).toISOString(), minutes, day: null });
    });
  }
  return rows;
}

/** A stable uuid-shaped id made from text (not secret — only so the same legacy row always gets the same id). */
export function uuidFromString(text: string): string {
  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b1, 0x85ebca6b];
  const words = seeds.map((seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
      h = (h + seed) >>> 0;
    }
    return h;
  });
  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${'89ab'[parseInt(hex[16], 16) % 4]}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * The server has no running session, but this device still holds one and the
 * server knows its row (finished or dropped). Should the device let go of it?
 * Not while it is a finished session waiting for the page number ("logged"):
 * its own finish is what turned the server's row from running to done, and
 * dropping it would close the page screen before the person can type.
 */
export function shouldDropLocalSession(local: Pick<ReadingSession, 'logged'>, serverKnowsRow: boolean): boolean {
  return serverKnowsRow && !local.logged;
}
