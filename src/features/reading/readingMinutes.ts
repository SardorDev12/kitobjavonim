import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { addMinutesToLog, type MinutesLog } from './readingMinutesCalc';

/**
 * The minutes spent in timed reading sessions, kept on this device only (no
 * database table yet — see the design notes): a small day → minutes map. It
 * feeds the daily-goal ring, the streak and the weekly bars.
 */
const STORAGE_KEY = 'reading.minutes';

let log: MinutesLog = {};
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

AsyncStorage.getItem(STORAGE_KEY)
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

export function recordReadingMinutes(minutes: number) {
  log = addMinutesToLog(log, minutes);
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(log)).catch(() => {});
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
