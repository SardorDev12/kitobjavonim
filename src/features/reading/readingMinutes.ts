import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { addBookMinutes, addMinutesToLog, type BookMinutes, type MinutesLog } from './readingMinutesCalc';

/**
 * The minutes spent in timed reading sessions, kept on this device only (no
 * database table yet — see the design notes): a small day → minutes map. It
 * feeds the daily-goal ring, the streak and the weekly bars.
 */
const STORAGE_KEY = 'reading.minutes';
const BOOK_KEY = 'reading.bookMinutes';

let bookLog: BookMinutes = {};

let log: MinutesLog = {};
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

const logLoaded = AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as MinutesLog;
      // Merge: a session finished while this was still loading must not be lost.
      const merged: MinutesLog = { ...parsed };
      for (const [key, value] of Object.entries(log)) merged[key] = Math.max(merged[key] ?? 0, value);
      log = merged;
      emit();
    } catch {
      // A damaged value is ignored; the next save overwrites it.
    }
  })
  .catch(() => {});

const booksLoaded = AsyncStorage.getItem(BOOK_KEY)
  .then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as BookMinutes;
      const merged: BookMinutes = { ...parsed };
      for (const [key, value] of Object.entries(bookLog)) merged[key] = Math.max(merged[key] ?? 0, value);
      bookLog = merged;
      emit();
    } catch {
      // A damaged value is ignored; the next save overwrites it.
    }
  })
  .catch(() => {});

/** The totals as they stand now (for the one-time upload of minutes read before syncing existed). */
export function getMinutesSnapshot(): { log: MinutesLog; books: BookMinutes } {
  return { log, books: bookLog };
}

/** Replaces the totals with what the server holds (the sum of every finished session on any device). */
export function applyRemoteMinutes(next: { log: MinutesLog; books: BookMinutes }) {
  log = next.log;
  bookLog = next.books;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(log)).catch(() => {});
  AsyncStorage.setItem(BOOK_KEY, JSON.stringify(bookLog)).catch(() => {});
}

/** Resolves once the saved totals have been read from the device. */
export const minutesLoaded: Promise<void> = Promise.all([logLoaded, booksLoaded]).then(() => undefined);

export function recordReadingMinutes(minutes: number, entryId?: string) {
  log = addMinutesToLog(log, minutes);
  if (entryId) {
    bookLog = addBookMinutes(bookLog, entryId, minutes);
    AsyncStorage.setItem(BOOK_KEY, JSON.stringify(bookLog)).catch(() => {});
  }
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(log)).catch(() => {});
}

/** Minutes read in timed sessions for one book. */
export function useBookMinutes(entryId: string | undefined): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (entryId ? bookLog[entryId] ?? 0 : 0),
    () => 0
  );
}

export function useMinutesLog(): MinutesLog {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => log,
    () => log
  );
}
